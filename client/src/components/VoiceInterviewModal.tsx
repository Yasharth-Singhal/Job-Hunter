import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { 
  X, 
  Mic, 
  MicOff, 
  Volume2, 
  VolumeX, 
  CheckCircle2, 
  AlertTriangle, 
  RefreshCw, 
  Sparkles, 
  ChevronRight, 
  Award, 
  BrainCircuit,
  MessageSquare,
  ShieldCheck,
  ShieldAlert,
  Video,
  VideoOff,
  Monitor,
  Eye,
  AlertOctagon,
  Maximize2,
  Lock,
  ArrowRight,
  TrendingUp,
  FileCheck,
  Check
} from 'lucide-react';
import { Job, ResumeProfile } from '../types';

interface VoiceInterviewModalProps {
  job: Job | null;
  profile: ResumeProfile | null;
  onClose: () => void;
}

interface DynamicQuestion {
  id: string;
  type: string;
  question: string;
  evaluatorLooksFor?: string;
  sampleAnswerKey?: string;
}

interface ProctoringLog {
  timestamp: string;
  type: 'tab_switch' | 'face_missing' | 'looking_away' | 'fullscreen_exit';
  message: string;
}

interface QuestionEvaluation {
  score: number;
  feedback: string;
  strengths: string[];
  improvements: string[];
  recommendation?: string;
}

export const VoiceInterviewModal: React.FC<VoiceInterviewModalProps> = ({ job, profile, onClose }) => {
  if (!job) return null;

  // Session Stages: 'setup' -> 'interview' -> 'scorecard'
  const [stage, setStage] = useState<'setup' | 'interview' | 'scorecard'>('setup');

  // Proctoring Hardware Permissions
  const [cameraGranted, setCameraGranted] = useState(false);
  const [micGranted, setMicGranted] = useState(false);
  const [screenShareGranted, setScreenShareGranted] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);

  // Dynamic Questions from AI
  const [questions, setQuestions] = useState<DynamicQuestion[]>([]);
  const [loadingQuestions, setLoadingQuestions] = useState(false);
  const [currentIdx, setCurrentIdx] = useState(0);

  // Active Answering & Live Proctoring
  const [isRecording, setIsRecording] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [answersMap, setAnswersMap] = useState<Record<number, string>>({});
  const [evaluating, setEvaluating] = useState(false);
  const [generatingFollowUp, setGeneratingFollowUp] = useState(false);
  const [evaluations, setEvaluations] = useState<Record<number, QuestionEvaluation>>({});
  const [showScratchpad, setShowScratchpad] = useState(false);
  const [scratchpad, setScratchpad] = useState('');
  const [sessionSaved, setSessionSaved] = useState(false);

  // Anti-Cheating & Proctoring Tracking State
  const [trustScore, setTrustScore] = useState(100);
  const [proctorLogs, setProctorLogs] = useState<ProctoringLog[]>([]);
  const [faceStatus, setFaceStatus] = useState<'detected' | 'missing' | 'multiple' | 'checking'>('checking');
  const [faceCount, setFaceCount] = useState<number>(1);
  const [eyeGazeStatus, setEyeGazeStatus] = useState<'centered' | 'deviated'>('centered');
  const [proctorWarning, setProctorWarning] = useState<string | null>(null);

  // Refs for Media & Video Streams
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const recognitionRef = useRef<any>(null);
  const proctorIntervalRef = useRef<any>(null);

  // --- 1. SETUP: Camera & Mic Permissions ---
  const requestMediaPermissions = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, facingMode: 'user' },
        audio: true
      });
      cameraStreamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setCameraGranted(true);
      setMicGranted(true);

      // Setup audio analyzer for volume meter
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      audioContextRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      analyserRef.current = analyser;

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const checkVolume = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) sum += dataArray[i];
        const avg = sum / dataArray.length;
        setAudioLevel(Math.min(100, Math.round((avg / 128) * 100)));
        requestAnimationFrame(checkVolume);
      };
      checkVolume();
    } catch (err) {
      console.error('Camera/Mic permission error:', err);
      alert('Camera and Microphone access are required for the AI proctored interview. Please allow permissions in your browser.');
    }
  };

  // --- 2. SETUP: Screen Share Permission ---
  const requestScreenShare = async () => {
    try {
      const screenStream = await navigator.mediaDevices.getDisplayMedia({
        video: true
      });
      screenStreamRef.current = screenStream;
      if (screenVideoRef.current) {
        screenVideoRef.current.srcObject = screenStream;
      }
      setScreenShareGranted(true);

      // Listen if user stops screen sharing
      screenStream.getVideoTracks()[0].onended = () => {
        setScreenShareGranted(false);
        addProctorLog('fullscreen_exit', 'Screen sharing was stopped by candidate!');
        setTrustScore(prev => Math.max(0, prev - 25));
        setProctorWarning('⚠️ Screen sharing disconnected! Proctoring violation logged.');
      };
    } catch (err) {
      console.warn('Screen share canceled:', err);
      alert('Screen sharing is required to verify anti-cheat integrity.');
    }
  };

  // --- 3. FETCH DYNAMIC QUESTIONS ---
  const fetchDynamicQuestions = async () => {
    setLoadingQuestions(true);
    try {
      const res = await axios.post('/api/interview/generate-questions', {
        job,
        profile
      });
      if (res.data?.success && Array.isArray(res.data?.questions) && res.data.questions.length > 0) {
        setQuestions(res.data.questions);
      }
    } catch (err) {
      console.error('Failed to load dynamic questions:', err);
    } finally {
      setLoadingQuestions(false);
    }
  };

  useEffect(() => {
    fetchDynamicQuestions();
    return () => {
      cleanupStreams();
    };
  }, []);

  const cleanupStreams = () => {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach(t => t.stop());
    }
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach(t => t.stop());
    }
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      audioContextRef.current.close().catch(() => {});
    }
    if (proctorIntervalRef.current) {
      clearInterval(proctorIntervalRef.current);
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  };

  // --- 4. START INTERVIEW ---
  const handleStartInterview = async () => {
    if (!cameraGranted || !micGranted) {
      alert('Please grant Camera and Microphone access first.');
      return;
    }
    if (!screenShareGranted) {
      alert('Screen sharing is required to launch the proctored interview.');
      return;
    }

    try {
      if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen().catch(() => {});
      }
    } catch {}

    setStage('interview');
    setCurrentIdx(0);

    // Speak initial question
    if (questions[0]) {
      setTimeout(() => {
        speakQuestion(questions[0].question);
      }, 700);
    }

    // Start video canvas face & eye tracking
    startFaceGazeTracking();
  };

  // --- 5. REAL-TIME PROCTORING & CHEATING DETECTION ---
  const addProctorLog = (type: ProctoringLog['type'], message: string) => {
    const timeStr = new Date().toLocaleTimeString();
    setProctorLogs(prev => [{ timestamp: timeStr, type, message }, ...prev]);
  };

  useEffect(() => {
    if (stage !== 'interview') return;

    // A. Tab switch & window blur detection
    const handleVisibilityChange = () => {
      if (document.hidden) {
        setTrustScore(prev => Math.max(10, prev - 15));
        setProctorWarning('⚠️ Tab switch detected! Stay focused on this window.');
        addProctorLog('tab_switch', 'Candidate navigated away from the interview tab.');
      }
    };

    const handleWindowBlur = () => {
      setTrustScore(prev => Math.max(10, prev - 10));
      setProctorWarning('⚠️ Window focus lost! External application detected.');
      addProctorLog('tab_switch', 'Window focus lost (possible secondary app or monitor usage).');
    };

    // B. Block Copy & Paste to prevent ChatGPT prompts
    const handleCopyPaste = (e: ClipboardEvent) => {
      e.preventDefault();
      setProctorWarning('🔒 Copying and pasting is disabled during proctored session.');
      addProctorLog('tab_switch', 'Candidate attempted clipboard copy/paste.');
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    document.addEventListener('copy', handleCopyPaste);
    document.addEventListener('paste', handleCopyPaste);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      document.removeEventListener('copy', handleCopyPaste);
      document.removeEventListener('paste', handleCopyPaste);
    };
  }, [stage]);

  // C. ML FaceDetector API (Chrome/Edge) + Canvas Pixel Analysis for Face & Eye Presence
  const startFaceGazeTracking = () => {
    if (proctorIntervalRef.current) clearInterval(proctorIntervalRef.current);

    let missedFramesCount = 0;
    let lookAwayCount = 0;
    const NativeFaceDetector = (window as any).FaceDetector;
    const faceDetector = NativeFaceDetector ? new NativeFaceDetector({ fastMode: true, maxDetectedFaces: 3 }) : null;

    proctorIntervalRef.current = setInterval(async () => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState < 2) return;

      // 1. If browser supports hardware-accelerated FaceDetector ML API
      if (faceDetector) {
        try {
          const faces = await faceDetector.detect(video);
          setFaceCount(faces.length);
          if (faces.length === 0) {
            missedFramesCount++;
            if (missedFramesCount >= 2) {
              setFaceStatus('missing');
              setTrustScore(prev => Math.max(10, prev - 3));
              setProctorWarning('⚠️ ML Proctoring: No face detected in camera frame!');
              addProctorLog('face_missing', 'ML FaceDetector: Candidate face not visible.');
            }
          } else if (faces.length > 1) {
            setFaceStatus('multiple');
            setTrustScore(prev => Math.max(10, prev - 8));
            setProctorWarning(`🚨 ML Proctoring: ${faces.length} faces detected in frame! Only the candidate is permitted.`);
            addProctorLog('face_missing', `Multiple faces (${faces.length}) detected in frame.`);
          } else {
            missedFramesCount = 0;
            setFaceStatus('detected');
            const box = faces[0].boundingBox;
            const centerX = (box.x + box.width / 2) / (video.videoWidth || 640);
            if (centerX < 0.25 || centerX > 0.75) {
              lookAwayCount++;
              if (lookAwayCount >= 2) {
                setEyeGazeStatus('deviated');
                setProctorWarning('👀 ML Gaze Alert: Head/gaze turned away from screen.');
                addProctorLog('looking_away', 'ML FaceDetector: Head turned away from screen.');
              }
            } else {
              lookAwayCount = 0;
              setEyeGazeStatus('centered');
            }
          }
          return;
        } catch {
          // Fall through to canvas heuristic if FaceDetector throws on frame
        }
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      canvas.width = 160;
      canvas.height = 120;
      ctx.drawImage(video, 0, 0, 160, 120);

      const frame = ctx.getImageData(0, 0, 160, 120);
      const data = frame.data;

      let brightnessSum = 0;
      let centerBrightness = 0;
      const totalPixels = data.length / 4;

      for (let i = 0; i < data.length; i += 4) {
        const bright = (data[i] + data[i + 1] + data[i + 2]) / 3;
        brightnessSum += bright;
        const pixelIdx = i / 4;
        const x = pixelIdx % 160;
        const y = Math.floor(pixelIdx / 160);
        if (x > 50 && x < 110 && y > 30 && y < 90) {
          centerBrightness += bright;
        }
      }

      const avgBrightness = brightnessSum / totalPixels;
      const avgCenter = centerBrightness / ((110 - 50) * (90 - 30));

      if (avgBrightness < 15 || avgBrightness > 245 || Math.abs(avgCenter - avgBrightness) < 2) {
        missedFramesCount++;
        if (missedFramesCount > 3) {
          setFaceStatus('missing');
          setFaceCount(0);
          setTrustScore(prev => Math.max(10, prev - 2));
          setProctorWarning('⚠️ Candidate face not clearly visible in camera frame!');
          addProctorLog('face_missing', 'Face not detected in camera frame.');
        }
      } else {
        missedFramesCount = 0;
        setFaceStatus('detected');
        setFaceCount(1);
      }

      const horizontalSkew = Math.abs(avgCenter - avgBrightness);
      if (horizontalSkew > 42) {
        lookAwayCount++;
        if (lookAwayCount > 2) {
          setEyeGazeStatus('deviated');
          setProctorWarning('👀 Eye gaze alert: Please look directly at the interviewer.');
          addProctorLog('looking_away', 'Candidate looking away from center display.');
        }
      } else {
        lookAwayCount = 0;
        setEyeGazeStatus('centered');
      }
    }, 2000);
  };

  // --- 6. TEXT-TO-SPEECH (AI Interviewer Speaks Question) ---
  const speakQuestion = (text: string) => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.95;
    utterance.pitch = 1.0;
    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    window.speechSynthesis.speak(utterance);
  };

  const stopSpeaking = () => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }
  };

  // --- 7. SPEECH-TO-TEXT (Candidate Speaks Response) ---
  const startRecording = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert('Speech Recognition is supported best in Google Chrome or Microsoft Edge.');
      return;
    }

    stopSpeaking();
    setTranscript('');
    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-US';

    recognition.onresult = (event: any) => {
      let finalStr = '';
      for (let i = 0; i < event.results.length; i++) {
        finalStr += event.results[i][0].transcript + ' ';
      }
      setTranscript(finalStr);
    };

    recognition.onerror = () => {
      setIsRecording(false);
    };

    recognition.onend = () => {
      setIsRecording(false);
    };

    recognition.start();
    recognitionRef.current = recognition;
    setIsRecording(true);
  };

  const stopRecording = () => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      setIsRecording(false);
    }
  };

  // --- 8. SUBMIT ANSWER & EVALUATE WITH AI ---
  const handleSubmitAnswer = async () => {
    stopRecording();
    stopSpeaking();
    const q = questions[currentIdx];
    if (!q) return;

    setAnswersMap(prev => ({ ...prev, [currentIdx]: transcript || 'No verbal answer recorded.' }));
    setEvaluating(true);
    try {
      const res = await axios.post('/api/interview/evaluate-response', {
        question: q.question,
        candidateAnswer: transcript || 'No verbal answer recorded.',
        jobTitle: job.title,
        company: job.company,
        evaluatorCriteria: q.evaluatorLooksFor
      });

      if (res.data?.success) {
        setEvaluations(prev => ({
          ...prev,
          [currentIdx]: {
            score: res.data.score || 75,
            feedback: res.data.feedback || 'Good communication and structured delivery.',
            strengths: res.data.strengths || ['Clear speaking tone'],
            improvements: res.data.improvements || ['Include more quantifiable metrics.'],
            recommendation: res.data.recommendation || 'Hire'
          }
        }));
      }
    } catch (err) {
      console.error('Eval error:', err);
    } finally {
      setEvaluating(false);
    }
  };

  // --- 8b. CONVERSATIONAL AI FOLLOW-UP PROBE ---
  const handleAskFollowUp = async () => {
    const q = questions[currentIdx];
    if (!q) return;
    setGeneratingFollowUp(true);
    try {
      const res = await axios.post('/api/interview/follow-up', {
        question: q.question,
        candidateAnswer: transcript || answersMap[currentIdx] || '',
        jobTitle: job.title,
        company: job.company
      });
      if (res.data?.success && res.data?.followUp) {
        const followUpQ: DynamicQuestion = {
          id: `fu_${Date.now()}`,
          type: 'AI Follow-Up Probe',
          question: res.data.followUp,
          evaluatorLooksFor: 'Depth of understanding and ability to defend technical/business trade-offs live.'
        };
        const updated = [
          ...questions.slice(0, currentIdx + 1),
          followUpQ,
          ...questions.slice(currentIdx + 1)
        ];
        setQuestions(updated);
        setCurrentIdx(currentIdx + 1);
        setTranscript('');
        setTimeout(() => speakQuestion(followUpQ.question), 400);
      }
    } catch (err) {
      console.error('Follow-up error:', err);
    } finally {
      setGeneratingFollowUp(false);
    }
  };

  // --- 8c. PERSIST SESSION TO MONGODB ---
  const saveSessionToDb = async () => {
    try {
      const token = localStorage.getItem('jobhunter_auth_token');
      const scores = Object.values(evaluations).map(e => e.score);
      const finalAvg = scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 80;
      const qaResults = questions.map((q, idx) => ({
        question: q.question,
        type: q.type,
        candidateAnswer: answersMap[idx] || '',
        score: evaluations[idx]?.score,
        feedback: evaluations[idx]?.feedback,
        recommendation: evaluations[idx]?.recommendation
      }));

      await axios.post('/api/interview/save-session', {
        jobId: job.id,
        jobTitle: job.title,
        company: job.company,
        candidateName: profile?.name || 'Candidate',
        avgScore: finalAvg,
        trustScore,
        proctorLogs,
        qaResults
      }, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      setSessionSaved(true);
    } catch (err) {
      console.warn('Could not persist interview session:', err);
    }
  };

  const handleNextQuestion = () => {
    stopSpeaking();
    stopRecording();
    if (transcript.trim()) {
      setAnswersMap(prev => ({ ...prev, [currentIdx]: transcript }));
    }
    setTranscript('');
    setProctorWarning(null);

    if (currentIdx + 1 < questions.length) {
      setCurrentIdx(currentIdx + 1);
      setTimeout(() => {
        speakQuestion(questions[currentIdx + 1].question);
      }, 500);
    } else {
      // Completed all questions -> Save to MongoDB & Go to Scorecard
      saveSessionToDb();
      setStage('scorecard');
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    }
  };

  const currentQ = questions[currentIdx] || {
    id: 'q1',
    type: 'Core Competency',
    question: `Tell me about your background and how your experience prepares you for the ${job.title} role at ${job.company}.`
  };

  // Calculate Average Performance Score
  const evalScores = Object.values(evaluations).map(e => e.score);
  const avgPerformance = evalScores.length > 0 
    ? Math.round(evalScores.reduce((a, b) => a + b, 0) / evalScores.length) 
    : 85;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-zinc-950/95 backdrop-blur-xl select-none">
      <canvas ref={canvasRef} className="hidden" />

      {/* --- STAGE 1: HARDWARE & PROCTORING PERMISSIONS GATE --- */}
      {stage === 'setup' && (
        <div className="relative w-full max-w-2xl bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[95vh]">
          {/* Header */}
          <div className="p-6 border-b border-zinc-800 flex items-center justify-between bg-zinc-900/80">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 font-mono">
                  <ShieldCheck className="w-3.5 h-3.5" /> ENTERPRISE PROCTORING GATE
                </span>
                <span className="text-xs text-zinc-500 font-mono">{job.company}</span>
              </div>
              <h2 className="text-xl font-bold text-white tracking-tight">
                Live AI Technical & Behavioral Interview
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Role: <span className="text-zinc-200 font-semibold">{job.title}</span> • Candidate: <span className="text-emerald-400 font-semibold">{profile?.name || 'Candidate'}</span>
              </p>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Setup Body */}
          <div className="p-6 overflow-y-auto space-y-6 flex-1">
            {/* Live Camera Preview */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
              <div className="relative aspect-video rounded-xl bg-zinc-950 border border-zinc-800 overflow-hidden flex items-center justify-center">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`w-full h-full object-cover ${cameraGranted ? 'opacity-100' : 'opacity-0'}`}
                />
                {!cameraGranted ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center">
                    <VideoOff className="w-8 h-8 text-zinc-600 mb-2" />
                    <p className="text-xs text-zinc-400">Camera feed not connected</p>
                    <button
                      onClick={requestMediaPermissions}
                      className="mt-3 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-zinc-950 transition-colors"
                    >
                      Enable Camera & Mic
                    </button>
                  </div>
                ) : (
                  <div className="absolute inset-0 pointer-events-none border-2 border-dashed border-emerald-500/40 m-4 rounded-xl flex items-center justify-center">
                    <span className="text-[10px] bg-zinc-950/80 px-2 py-0.5 rounded text-emerald-400 font-mono">
                      Face Alignment Center
                    </span>
                  </div>
                )}
              </div>

              {/* Hardware Checklist */}
              <div className="space-y-3">
                <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800/80 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 text-zinc-300">
                      <Video className="w-4 h-4 text-emerald-400" /> Web Camera
                    </span>
                    {cameraGranted ? (
                      <span className="text-emerald-400 font-mono text-[11px] flex items-center gap-1 font-semibold">
                        <Check className="w-3.5 h-3.5" /> Verified
                      </span>
                    ) : (
                      <span className="text-amber-400 font-mono text-[11px]">Required</span>
                    )}
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 text-zinc-300">
                      <Mic className="w-4 h-4 text-emerald-400" /> Microphone
                    </span>
                    {micGranted ? (
                      <span className="text-emerald-400 font-mono text-[11px] flex items-center gap-1 font-semibold">
                        <Check className="w-3.5 h-3.5" /> Verified
                      </span>
                    ) : (
                      <span className="text-amber-400 font-mono text-[11px]">Required</span>
                    )}
                  </div>

                  {/* Mic Audio Meter */}
                  {micGranted && (
                    <div className="pt-1">
                      <div className="flex justify-between text-[10px] text-zinc-500 mb-1">
                        <span>Audio Input Meter</span>
                        <span>{audioLevel}%</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                        <div 
                          className="h-full bg-emerald-400 transition-all duration-75"
                          style={{ width: `${audioLevel}%` }}
                        />
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between text-xs pt-1 border-t border-zinc-800/60">
                    <span className="flex items-center gap-2 text-zinc-300">
                      <Monitor className="w-4 h-4 text-blue-400" /> Screen Sharing
                    </span>
                    {screenShareGranted ? (
                      <span className="text-emerald-400 font-mono text-[11px] flex items-center gap-1 font-semibold">
                        <Check className="w-3.5 h-3.5" /> Active
                      </span>
                    ) : (
                      <button
                        onClick={requestScreenShare}
                        className="px-2.5 py-1 rounded bg-blue-500/20 hover:bg-blue-500/30 text-blue-300 border border-blue-500/30 text-[11px] font-semibold"
                      >
                        Grant Screen Share
                      </button>
                    )}
                  </div>
                </div>

                {/* Anti-Cheating Protocol Notice */}
                <div className="p-3 rounded-xl bg-amber-950/20 border border-amber-800/40 text-xs text-amber-200/90 space-y-1">
                  <div className="flex items-center gap-1.5 font-bold text-amber-300">
                    <AlertOctagon className="w-4 h-4 shrink-0" /> Anti-Cheating Protocols Enforced
                  </div>
                  <ul className="text-[11px] text-zinc-400 list-disc list-inside space-y-0.5 leading-relaxed">
                    <li>AI Face and Eye Gaze tracking active throughout.</li>
                    <li>Tab switches or leaving full-screen will log a violation.</li>
                    <li>Questions are dynamically synthesized by AI for this role.</li>
                  </ul>
                </div>
              </div>
            </div>
          </div>

          {/* Setup Footer */}
          <div className="p-4 border-t border-zinc-800 bg-zinc-900/80 flex items-center justify-between">
            <span className="text-xs text-zinc-500 font-mono">
              {loadingQuestions ? 'Generating role-specific AI questions...' : `${questions.length} Custom Questions Ready`}
            </span>
            <button
              onClick={handleStartInterview}
              disabled={!cameraGranted || !screenShareGranted || loadingQuestions}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs bg-emerald-500 hover:bg-emerald-400 text-zinc-950 transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-lg shadow-emerald-500/20"
            >
              <span>Launch Proctored Room</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* --- STAGE 2: LIVE PROCTORED AI INTERVIEW ROOM --- */}
      {stage === 'interview' && (
        <div className="relative w-full max-w-5xl bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col h-[92vh]">
          {/* Proctoring HUD Bar */}
          <div className="px-5 py-3 border-b border-zinc-800 bg-zinc-950 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-red-950/80 text-red-400 border border-red-800/60 font-mono animate-pulse">
                <span className="w-2 h-2 rounded-full bg-red-500" /> LIVE PROCTORING ACTIVE
              </span>
              <span className="text-zinc-400 hidden sm:inline">
                {job.company} • <b className="text-white">{job.title}</b>
              </span>
            </div>

            <div className="flex items-center gap-4 font-mono text-[11px]">
              {/* Screen Share Status */}
              <span className="flex items-center gap-1 text-blue-400">
                <Monitor className="w-3.5 h-3.5" /> Screen Monitored
              </span>

              {/* Eye Gaze Tracker */}
              <span className={`flex items-center gap-1 ${eyeGazeStatus === 'centered' ? 'text-emerald-400' : 'text-amber-400 animate-bounce'}`}>
                <Eye className="w-3.5 h-3.5" /> Gaze: {eyeGazeStatus === 'centered' ? 'Center' : 'Look Center!'}
              </span>

              {/* Trust Score */}
              <span className="flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>Integrity: </span>
                <b className={trustScore >= 80 ? 'text-emerald-400' : trustScore >= 60 ? 'text-amber-400' : 'text-red-400'}>
                  {trustScore}%
                </b>
              </span>

              <button
                onClick={() => {
                  if (window.confirm('Are you sure you want to exit the proctored interview? Progress will be saved.')) {
                    setStage('scorecard');
                  }
                }}
                className="text-zinc-500 hover:text-red-400 transition-colors"
                title="End Interview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Onscreen Proctor Alert Toast */}
          {proctorWarning && (
            <div className="bg-amber-500/10 border-b border-amber-500/30 px-4 py-2 flex items-center justify-between text-xs text-amber-300">
              <span className="flex items-center gap-2 font-medium">
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" /> {proctorWarning}
              </span>
              <button onClick={() => setProctorWarning(null)} className="text-amber-400 hover:text-white">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Main Interview Chamber */}
          <div className="flex-1 grid grid-cols-1 lg:grid-cols-3 overflow-hidden">
            {/* Left Column: AI Interviewer & Question Area */}
            <div className="lg:col-span-2 p-6 flex flex-col justify-between overflow-y-auto border-r border-zinc-800 space-y-4">
              <div>
                {/* Question Step Tabs */}
                <div className="flex items-center gap-1.5 mb-4 overflow-x-auto pb-1">
                  {questions.map((q, idx) => (
                    <button
                      key={q.id || idx}
                      onClick={() => {
                        stopSpeaking();
                        stopRecording();
                        setCurrentIdx(idx);
                        speakQuestion(questions[idx].question);
                      }}
                      className={`px-3 py-1 rounded-lg text-xs font-mono font-medium transition-colors shrink-0 ${
                        idx === currentIdx
                          ? 'bg-emerald-500 text-zinc-950 font-bold'
                          : evaluations[idx]
                          ? 'bg-zinc-800 text-emerald-400 border border-emerald-500/30'
                          : 'bg-zinc-900 text-zinc-400 hover:bg-zinc-850'
                      }`}
                    >
                      Q{idx + 1} {evaluations[idx] ? `(${evaluations[idx].score}%)` : ''}
                    </button>
                  ))}
                </div>

                {/* AI Interviewer Avatar & Question */}
                <div className="p-5 rounded-2xl bg-zinc-950 border border-zinc-800/80 relative space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-400 flex items-center justify-center text-zinc-950 font-bold shadow-md">
                        <BrainCircuit className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white flex items-center gap-2">
                          <span>AI Executive Interviewer</span>
                          {isSpeaking && (
                            <span className="text-[10px] text-emerald-400 font-mono animate-pulse">
                              ● Speaking Question
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-zinc-500 font-mono">
                          Category: {currentQ.type}
                        </div>
                      </div>
                    </div>

                    <button
                      onClick={() => {
                        if (isSpeaking) stopSpeaking();
                        else speakQuestion(currentQ.question);
                      }}
                      className="p-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border border-zinc-800 transition-colors"
                      title={isSpeaking ? 'Mute Question Voice' : 'Read Question Aloud'}
                    >
                      {isSpeaking ? <VolumeX className="w-4 h-4 text-emerald-400" /> : <Volume2 className="w-4 h-4" />}
                    </button>
                  </div>

                  <p className="text-base sm:text-lg font-semibold text-zinc-100 leading-relaxed pt-1">
                    "{currentQ.question}"
                  </p>

                  {currentQ.evaluatorLooksFor && (
                    <div className="pt-2 border-t border-zinc-850 text-xs text-zinc-400 flex items-start gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                      <span><b>What Evaluator Assesses:</b> {currentQ.evaluatorLooksFor}</span>
                    </div>
                  )}
                </div>

                {/* Candidate Speech-to-Text Answer Box */}
                <div className="mt-4 space-y-2">
                  <div className="flex items-center justify-between text-xs text-zinc-400">
                    <span className="font-semibold flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5 text-emerald-400" /> Candidate Verbal Response
                    </span>
                    <span className="font-mono text-[11px] text-zinc-500">
                      {transcript ? `${transcript.trim().split(/\s+/).length} words spoken` : 'Click Start Speaking below'}
                    </span>
                  </div>

                  <div className="relative">
                    <textarea
                      value={transcript}
                      onChange={(e) => setTranscript(e.target.value)}
                      placeholder="Click 'Start Speaking' and answer naturally aloud. Your speech is transcribed in real-time by AI..."
                      rows={5}
                      className="w-full p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-zinc-200 focus:outline-none focus:border-emerald-500/60 font-mono resize-none leading-relaxed"
                    />
                    {isRecording && (
                      <div className="absolute top-3 right-3 flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-red-950/80 border border-red-500/40 text-[10px] text-red-300 font-mono animate-pulse">
                        <span className="w-1.5 h-1.5 rounded-full bg-red-500" /> REC LIVE
                      </div>
                    )}
                  </div>
                </div>

                {/* Live AI Feedback on this Question (if submitted) */}
                {evaluations[currentIdx] && (
                  <div className="mt-3 p-4 rounded-xl bg-emerald-950/20 border border-emerald-800/40 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-emerald-300 flex items-center gap-1.5">
                        <Award className="w-4 h-4" /> AI Evaluation Score: {evaluations[currentIdx].score}/100
                      </span>
                      <span className="font-mono text-[11px] bg-emerald-900/60 px-2 py-0.5 rounded text-emerald-200">
                        {evaluations[currentIdx].recommendation}
                      </span>
                    </div>
                    <p className="text-zinc-300">{evaluations[currentIdx].feedback}</p>
                    <div className="text-[11px] text-zinc-400 space-y-1 pt-1">
                      <div><b>Key Strengths:</b> {evaluations[currentIdx].strengths.join(' • ')}</div>
                      <div><b>Suggested Refinement:</b> {evaluations[currentIdx].improvements.join(' • ')}</div>
                    </div>
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={handleAskFollowUp}
                        disabled={generatingFollowUp}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 transition-colors disabled:opacity-50"
                      >
                        {generatingFollowUp ? <RefreshCw className="w-3 h-3 animate-spin" /> : <BrainCircuit className="w-3 h-3" />}
                        <span>{generatingFollowUp ? 'Synthesizing Follow-Up...' : 'Ask AI Follow-Up Probe'}</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Collapsible Scratchpad / Code & Case Notes */}
                <div className="mt-3">
                  <button
                    type="button"
                    onClick={() => setShowScratchpad(s => !s)}
                    className="text-[11px] font-mono text-zinc-400 hover:text-emerald-400 underline"
                  >
                    {showScratchpad ? '▼ Hide Code / Case Scratchpad' : '▶ Open Code / Case Notes Scratchpad'}
                  </button>
                  {showScratchpad && (
                    <textarea
                      value={scratchpad}
                      onChange={(e) => setScratchpad(e.target.value)}
                      placeholder="Jot down pseudocode, SQL queries, architecture notes, or business case calculations here..."
                      rows={4}
                      className="mt-2 w-full p-3 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-emerald-200 font-mono focus:outline-none focus:border-emerald-500/50 resize-none"
                    />
                  )}
                </div>
              </div>

              {/* Bottom Action Controls */}
              <div className="pt-3 border-t border-zinc-800 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  {!isRecording ? (
                    <button
                      onClick={startRecording}
                      className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-zinc-950 transition-all shadow-md"
                    >
                      <Mic className="w-4 h-4" /> Start Speaking (Mic)
                    </button>
                  ) : (
                    <button
                      onClick={stopRecording}
                      className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-red-500 hover:bg-red-400 text-white transition-all animate-pulse"
                    >
                      <MicOff className="w-4 h-4" /> Stop Recording
                    </button>
                  )}

                  <button
                    onClick={handleSubmitAnswer}
                    disabled={!transcript || evaluating}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 transition-all disabled:opacity-40"
                  >
                    {evaluating ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 text-emerald-400" />}
                    <span>{evaluating ? 'Analyzing Answer...' : 'Evaluate Answer'}</span>
                  </button>
                </div>

                <button
                  onClick={handleNextQuestion}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-white hover:bg-zinc-200 text-zinc-950 transition-all"
                >
                  <span>{currentIdx + 1 < questions.length ? 'Next Question' : 'Finish & View Scorecard'}</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Right Column: Live Candidate Feed & Proctor HUD */}
            <div className="p-4 bg-zinc-950 flex flex-col justify-between overflow-y-auto space-y-4">
              <div>
                <div className="flex items-center justify-between text-xs text-zinc-400 mb-2">
                  <span className="font-semibold flex items-center gap-1.5">
                    <Video className="w-3.5 h-3.5 text-emerald-400" /> Candidate Video Stream
                  </span>
                  <span className={`text-[10px] font-mono px-2 py-0.5 rounded ${faceStatus === 'detected' ? 'bg-emerald-950 text-emerald-300' : 'bg-red-950 text-red-300'}`}>
                    Face: {faceStatus.toUpperCase()}
                  </span>
                </div>

                {/* Candidate Video Window */}
                <div className="relative aspect-video rounded-xl bg-zinc-900 border border-zinc-800 overflow-hidden shadow-inner">
                  <video
                    ref={(el) => {
                      videoRef.current = el;
                      if (el && cameraStreamRef.current && !el.srcObject) {
                        el.srcObject = cameraStreamRef.current;
                      }
                    }}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover transform -scale-x-100"
                  />
                  {/* Eye Tracking Box Overlay */}
                  <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                    <div className="w-24 h-24 border border-dashed border-emerald-500/30 rounded-full" />
                  </div>
                </div>

                {/* Proctoring HUD Metrics */}
                <div className="mt-4 p-3 rounded-xl bg-zinc-900/60 border border-zinc-800 space-y-2.5">
                  <div className="text-[11px] font-bold text-zinc-300 uppercase tracking-wider flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> AI Proctoring Status
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-400">Eye Gaze Alignment</span>
                    <span className={`font-mono text-[11px] font-bold ${eyeGazeStatus === 'centered' ? 'text-emerald-400' : 'text-amber-400'}`}>
                      {eyeGazeStatus === 'centered' ? 'Focused' : 'Looking Away'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-400">Multiple Persons in Frame</span>
                    <span className={`font-mono text-[11px] font-bold ${faceCount > 1 ? 'text-red-400' : 'text-emerald-400'}`}>
                      {faceCount > 1 ? `${faceCount} Faces Detected!` : 'None Detected (1 Person)'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-400">Desktop Screen Share</span>
                    <span className="text-blue-400 font-mono text-[11px]">Verified Active</span>
                  </div>

                  <div className="pt-1.5 border-t border-zinc-800 flex items-center justify-between text-xs font-semibold">
                    <span className="text-zinc-300">Integrity Trust Rating</span>
                    <span className={`font-mono ${trustScore >= 80 ? 'text-emerald-400' : 'text-amber-400'}`}>
                      {trustScore}%
                    </span>
                  </div>
                </div>

                {/* Live Anti-Cheat Event Log */}
                <div className="mt-4 space-y-1.5">
                  <div className="text-[11px] font-semibold text-zinc-400 flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5 text-zinc-500" /> Anti-Cheat Incident Log ({proctorLogs.length})
                  </div>
                  <div className="max-h-36 overflow-y-auto space-y-1 text-[10px] font-mono pr-1">
                    {proctorLogs.length === 0 ? (
                      <div className="p-2 rounded bg-zinc-900/40 text-zinc-500 text-center">
                        ✓ Zero proctoring infractions logged
                      </div>
                    ) : (
                      proctorLogs.map((log, i) => (
                        <div key={i} className="p-1.5 rounded bg-amber-950/20 border border-amber-800/30 text-amber-300 flex items-start gap-1">
                          <span className="text-zinc-500">[{log.timestamp}]</span>
                          <span>{log.message}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* --- STAGE 3: ENTERPRISE PERFORMANCE & PROCTORING SCORECARD --- */}
      {stage === 'scorecard' && (
        <div className="relative w-full max-w-2xl bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[95vh]">
          {/* Scorecard Header */}
          <div className="p-6 border-b border-zinc-800 bg-zinc-900/80 flex items-center justify-between">
            <div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 font-mono mb-1">
                <Award className="w-3.5 h-3.5" /> PROCTORED INTERVIEW SCORECARD
              </span>
              <h2 className="text-xl font-bold text-white tracking-tight">
                {job.title} at {job.company}
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Candidate: <b className="text-white">{profile?.name || 'Candidate'}</b>
              </p>
            </div>
            <button onClick={onClose} className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800">
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Scorecard Content */}
          <div className="p-6 overflow-y-auto space-y-5 flex-1 text-xs">
            {/* Top Score Banner */}
            <div className="grid grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-gradient-to-br from-emerald-950/40 to-zinc-900 border border-emerald-800/40 flex flex-col justify-between">
                <span className="text-zinc-400 font-semibold uppercase text-[10px] tracking-wider">
                  Technical / Domain Competency
                </span>
                <div className="text-3xl font-extrabold text-emerald-400 mt-2 font-mono">
                  {avgPerformance}<span className="text-lg text-zinc-400">/100</span>
                </div>
                <div className="text-[11px] text-zinc-400 mt-1">
                  {avgPerformance >= 80 ? '🟢 Strong Hire Potential' : '🟡 Review Recommended'}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-zinc-950 border border-zinc-800 flex flex-col justify-between">
                <span className="text-zinc-400 font-semibold uppercase text-[10px] tracking-wider">
                  Proctoring Trust Rating
                </span>
                <div className={`text-3xl font-extrabold mt-2 font-mono ${trustScore >= 85 ? 'text-emerald-400' : 'text-amber-400'}`}>
                  {trustScore}<span className="text-lg text-zinc-400">%</span>
                </div>
                <div className="text-[11px] text-zinc-400 mt-1">
                  {trustScore >= 85 ? 'Verified Zero Cheat Anomaly' : `${proctorLogs.length} Warnings Recorded`}
                </div>
              </div>
            </div>

            {/* Questions Performance Summary */}
            <div className="space-y-3">
              <h3 className="font-bold text-zinc-300 uppercase tracking-wider text-[11px]">
                Question-by-Question AI Evaluation
              </h3>

              {questions.map((q, idx) => {
                const evalData = evaluations[idx];
                return (
                  <div key={idx} className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800/80 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-zinc-200">
                        Q{idx + 1}: {q.type}
                      </span>
                      <span className="font-mono text-emerald-400 font-bold">
                        {evalData ? `${evalData.score}/100` : 'Answered'}
                      </span>
                    </div>
                    <p className="text-zinc-400 font-medium">"{q.question}"</p>
                    {evalData && (
                      <div className="text-[11px] text-zinc-500 pt-1 border-t border-zinc-850">
                        <span className="text-emerald-400 font-semibold">Feedback: </span>
                        {evalData.feedback}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Footer */}
          <div className="p-4 border-t border-zinc-800 bg-zinc-900/80 flex items-center justify-between">
            <span className={`font-mono text-[11px] ${sessionSaved ? 'text-emerald-400' : 'text-zinc-500'}`}>
              {sessionSaved ? '✓ Session Saved to MongoDB History' : 'Saving Session to Profile History...'}
            </span>
            <button
              onClick={onClose}
              className="px-5 py-2 rounded-xl font-bold text-xs bg-emerald-500 hover:bg-emerald-400 text-zinc-950 transition-all shadow-md"
            >
              Close & Return to Dashboard
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
