import { useState, useRef, useCallback, useEffect } from 'react';
import { getRealtimeHttpBase } from '../utils/realtimeConfig';

/**
 * Custom React Hook for Voice Recording using MediaRecorder Browser API
 */
export function useVoiceRecorder() {
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0); // in seconds
  const [audioBlob, setAudioBlob] = useState(null);
  const [audioUrl, setAudioUrl] = useState(null);
  const [mimeType, setMimeType] = useState('audio/webm');
  const [hasPermission, setHasPermission] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState(null);

  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const timerRef = useRef(null);

  /**
   * Start Voice Recording
   */
  const startRecording = useCallback(async () => {
    try {
      setError(null);
      setAudioBlob(null);
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl);
        setAudioUrl(null);
      }

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Microphone access is not supported in this browser.');
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setHasPermission(true);

      // Determine best supported MIME type
      let chosenMime = 'audio/webm';
      if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) {
        chosenMime = 'audio/webm;codecs=opus';
      } else if (MediaRecorder.isTypeSupported('audio/mp4')) {
        chosenMime = 'audio/mp4';
      } else if (MediaRecorder.isTypeSupported('audio/ogg')) {
        chosenMime = 'audio/ogg';
      }

      setMimeType(chosenMime);
      const mediaRecorder = new MediaRecorder(stream, { mimeType: chosenMime });
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: chosenMime });
        const url = URL.createObjectURL(blob);
        setAudioBlob(blob);
        setAudioUrl(url);

        // Stop microphone stream tracks
        stream.getTracks().forEach((track) => track.stop());
      };

      mediaRecorder.start(100); // Collect slice every 100ms
      setIsRecording(true);
      setRecordingTime(0);

      // Start elapsed recording timer
      timerRef.current = setInterval(() => {
        setRecordingTime((prev) => prev + 1);
      }, 1000);

      console.log('[VoiceRecorder] Recording started...');
    } catch (err) {
      console.error('[VoiceRecorder] Error starting recording:', err);
      setHasPermission(false);
      setError(err.message || 'Failed to gain microphone permission.');
    }
  }, [audioUrl]);

  /**
   * Stop Voice Recording
   */
  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setIsRecording(false);
    console.log('[VoiceRecorder] Recording stopped.');
  }, []);

  /**
   * Clear Current Recording
   */
  const clearRecording = useCallback(() => {
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
    }
    setAudioBlob(null);
    setAudioUrl(null);
    setRecordingTime(0);
    setError(null);
  }, [audioUrl]);

  /**
   * Helper to convert Blob to Base64 String
   */
  const blobToBase64 = (blob) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  };

  /**
   * Upload / Send Voice Recording Payload
   */
  const sendVoiceRecording = useCallback(async ({ sessionId, senderId, senderName, receiverId, sendViaSocketFn }) => {
    if (!audioBlob) {
      throw new Error('No audio recording available to send.');
    }

    try {
      setIsUploading(true);
      setError(null);

      const base64Audio = await blobToBase64(audioBlob);

      const payload = {
        sessionId: sessionId || 'default_session',
        senderId,
        senderName,
        receiverId: receiverId || '',
        audioData: base64Audio,
        durationSec: recordingTime || 1,
        mimeType
      };

      if (typeof sendViaSocketFn === 'function') {
        // Send via Socket.io notification handler
        await new Promise((resolve, reject) => {
          sendViaSocketFn(payload, (res) => {
            if (res && res.success) resolve(res.message);
            else reject(new Error(res?.error || 'Failed to send voice message via socket.'));
          });
        });
      } else {
        // Send via REST fallback endpoint
        const response = await fetch(`${getRealtimeHttpBase()}/api/voice/upload`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const result = await response.json();
        if (!result.success) {
          throw new Error(result.error || 'Failed to upload voice recording.');
        }
      }

      console.log('[VoiceRecorder] Voice message uploaded successfully!');
      clearRecording();
      return true;
    } catch (err) {
      console.error('[VoiceRecorder] Upload error:', err);
      setError(err.message || 'Failed to upload voice message.');
      return false;
    } finally {
      setIsUploading(false);
    }
  }, [audioBlob, recordingTime, mimeType, clearRecording]);

  // Clean up timer on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  return {
    isRecording,
    recordingTime,
    audioBlob,
    audioUrl,
    hasPermission,
    isUploading,
    error,
    startRecording,
    stopRecording,
    clearRecording,
    sendVoiceRecording
  };
}
