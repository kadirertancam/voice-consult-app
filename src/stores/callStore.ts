import { create } from 'zustand';
import { invokeEdgeFunction, supabase, createRealtimeChannel } from '../lib/supabase';
import type { Call, SignalingMessage } from '../types/database';

interface CallState {
  currentCall: Call | null;
  isInCall: boolean;
  callStatus: 'idle' | 'initiating' | 'ringing' | 'connecting' | 'connected' | 'ended';
  peerConnection: RTCPeerConnection | null;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  isMuted: boolean;
  callDuration: number;
  connectionQuality: 'excellent' | 'good' | 'poor' | 'unknown';
  
  // Actions
  initiateCall: (consultantId: string) => Promise<string>;
  answerCall: (callId: string) => Promise<void>;
  endCall: () => Promise<void>;
  rejectCall: (callId: string) => Promise<void>;
  toggleMute: () => void;
  startCallTimer: () => void;
  stopCallTimer: () => void;
  setupWebRTC: (callId: string, isInitiator: boolean) => Promise<void>;
  cleanup: () => void;
}

// WebRTC configuration
const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

let callTimer: NodeJS.Timeout | null = null;

export const useCallStore = create<CallState>((set, get) => ({
  currentCall: null,
  isInCall: false,
  callStatus: 'idle',
  peerConnection: null,
  localStream: null,
  remoteStream: null,
  isMuted: false,
  callDuration: 0,
  connectionQuality: 'unknown',

  initiateCall: async (consultantId: string) => {
    try {
      set({ callStatus: 'initiating' });
      
      const response = await invokeEdgeFunction('initiate-call', {
        consultantId,
        callType: 'audio',
      });
      
      if (response.data) {
        const callId = response.data.callId;
        set({ 
          currentCall: { 
            id: callId,
            consultant_id: consultantId,
            status: 'pending',
            ...response.data 
          } as Call,
          isInCall: true,
          callStatus: 'ringing',
        });
        
        // Setup WebRTC as initiator
        await get().setupWebRTC(callId, true);
        
        return callId;
      } else {
        throw new Error(response.error?.message || 'Çağrı başlatılamadı');
      }
    } catch (error: any) {
      console.error('Çağrı başlatma hatası:', error);
      set({ callStatus: 'idle' });
      throw error;
    }
  },

  answerCall: async (callId: string) => {
    try {
      set({ callStatus: 'connecting' });
      
      // Setup WebRTC as receiver
      await get().setupWebRTC(callId, false);
      
      const response = await invokeEdgeFunction('webrtc-signaling', {
        callId,
        action: 'answer',
      });
      
      if (response.data) {
        set({ 
          callStatus: 'connected',
          isInCall: true,
        });
        get().startCallTimer();
      }
    } catch (error: any) {
      console.error('Çağrı cevaplayma hatası:', error);
      throw error;
    }
  },

  endCall: async () => {
    try {
      const { currentCall } = get();
      if (!currentCall) return;
      
      await invokeEdgeFunction('webrtc-signaling', {
        callId: currentCall.id,
        action: 'end',
      });
      
      get().cleanup();
    } catch (error: any) {
      console.error('Çağrı sonlandırma hatası:', error);
      get().cleanup(); // Cleanup anyway
    }
  },

  rejectCall: async (callId: string) => {
    try {
      await invokeEdgeFunction('webrtc-signaling', {
        callId,
        action: 'reject',
      });
      
      get().cleanup();
    } catch (error: any) {
      console.error('Çağrı reddetme hatası:', error);
      get().cleanup(); // Cleanup anyway
    }
  },

  toggleMute: () => {
    const { localStream, isMuted } = get();
    if (localStream) {
      localStream.getAudioTracks().forEach(track => {
        track.enabled = isMuted; // Toggle
      });
      set({ isMuted: !isMuted });
    }
  },

  startCallTimer: () => {
    get().stopCallTimer(); // Clear any existing timer
    
    callTimer = setInterval(() => {
      set(state => ({ callDuration: state.callDuration + 1 }));
    }, 1000);
  },

  stopCallTimer: () => {
    if (callTimer) {
      clearInterval(callTimer);
      callTimer = null;
    }
  },

  setupWebRTC: async (callId: string, isInitiator: boolean) => {
    try {
      // Get user media
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      
      set({ localStream: stream });
      
      // Create peer connection
      const pc = new RTCPeerConnection(RTC_CONFIG);
      
      // Add local stream to peer connection
      stream.getTracks().forEach(track => {
        pc.addTrack(track, stream);
      });
      
      // Handle remote stream
      pc.ontrack = (event) => {
        const remoteStream = event.streams[0];
        set({ remoteStream });
      };
      
      // Handle ICE candidates
      pc.onicecandidate = async (event) => {
        if (event.candidate) {
          try {
            await invokeEdgeFunction('webrtc-signaling', {
              callId,
              action: 'ice',
              iceCandidate: event.candidate,
            });
          } catch (error) {
            console.error('ICE candidate gönderme hatası:', error);
          }
        }
      };
      
      // Handle connection state changes
      pc.onconnectionstatechange = () => {
        console.log('Connection state:', pc.connectionState);
        
        switch (pc.connectionState) {
          case 'connected':
            set({ 
              callStatus: 'connected',
              connectionQuality: 'good',
            });
            get().startCallTimer();
            break;
          case 'disconnected':
          case 'failed':
          case 'closed':
            get().cleanup();
            break;
        }
      };
      
      set({ peerConnection: pc });
      
      // If initiator, create offer
      if (isInitiator) {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        
        await invokeEdgeFunction('webrtc-signaling', {
          callId,
          action: 'connect',
          sdp: offer,
        });
      }
      
    } catch (error: any) {
      console.error('WebRTC kurulum hatası:', error);
      throw error;
    }
  },

  cleanup: () => {
    const { peerConnection, localStream } = get();
    
    // Stop call timer
    get().stopCallTimer();
    
    // Close peer connection
    if (peerConnection) {
      peerConnection.close();
    }
    
    // Stop local stream
    if (localStream) {
      localStream.getTracks().forEach(track => track.stop());
    }
    
    // Reset state
    set({
      currentCall: null,
      isInCall: false,
      callStatus: 'idle',
      peerConnection: null,
      localStream: null,
      remoteStream: null,
      isMuted: false,
      callDuration: 0,
      connectionQuality: 'unknown',
    });
  },
}));

// Setup real-time call events listener
if (typeof window !== 'undefined') {
  const callChannel = createRealtimeChannel('call-events');
  
  callChannel
    .on('postgres_changes', 
      { 
        event: '*', 
        schema: 'public', 
        table: 'call_events' 
      }, 
      (payload) => {
        console.log('Call event received:', payload);
        // Handle real-time call events
        // This could trigger UI updates for incoming calls, call status changes, etc.
      }
    )
    .subscribe();
}
