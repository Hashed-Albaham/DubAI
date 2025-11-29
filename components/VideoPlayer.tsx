import React, { useRef, useEffect, useState } from 'react';
import { Play, Pause, Volume2, VolumeX, RefreshCw } from 'lucide-react';

interface VideoPlayerProps {
  videoUrl: string;
  audioUrl: string | null;
  syncOffset: number; // Seconds to delay/advance audio relative to video
  onTimeUpdate?: (time: number) => void;
}

const VideoPlayer: React.FC<VideoPlayerProps> = ({ videoUrl, audioUrl, syncOffset, onTimeUpdate }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  
  const [isPlaying, setIsPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [isMuted, setIsMuted] = useState(false); // Controls the AI AUDIO mute, video is always muted visually

  // Initial Setup
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = true; // Always mute original video
    }
  }, [videoUrl]);

  // Sync Logic Loop
  useEffect(() => {
    let animationFrameId: number;

    const syncLoop = () => {
      if (!videoRef.current || !audioRef.current) return;
      
      // If we have an AI audio track, it drives the bus
      if (audioUrl) {
        // Sync video time to audio time + offset
        // But clamp it to video duration
        const targetVideoTime = Math.max(0, audioRef.current.currentTime + syncOffset);
        
        // Only force seek if drift is significant (> 0.1s) to avoid jitter
        if (Math.abs(videoRef.current.currentTime - targetVideoTime) > 0.15) {
             videoRef.current.currentTime = targetVideoTime;
        }

        // Sync Play State
        if (!audioRef.current.paused && videoRef.current.paused) {
          videoRef.current.play().catch(() => {});
        } else if (audioRef.current.paused && !videoRef.current.paused) {
          videoRef.current.pause();
        }

        // Check for end
        if (audioRef.current.ended) {
             videoRef.current.pause();
             setIsPlaying(false);
        }

        setCurrentTime(audioRef.current.currentTime);
        if (onTimeUpdate) onTimeUpdate(audioRef.current.currentTime);

      } else {
        // Fallback: Just play video normally if no audio generated yet
        setCurrentTime(videoRef.current.currentTime);
        if (onTimeUpdate) onTimeUpdate(videoRef.current.currentTime);
      }

      animationFrameId = requestAnimationFrame(syncLoop);
    };

    if (isPlaying) {
      syncLoop();
    }

    return () => cancelAnimationFrame(animationFrameId);
  }, [isPlaying, audioUrl, syncOffset, onTimeUpdate]);


  const togglePlay = () => {
    if (audioUrl && audioRef.current) {
      if (isPlaying) {
        audioRef.current.pause();
      } else {
        audioRef.current.play();
      }
    } else if (videoRef.current) {
      if (isPlaying) {
        videoRef.current.pause();
      } else {
        videoRef.current.play();
      }
    }
    setIsPlaying(!isPlaying);
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const time = parseFloat(e.target.value);
    setCurrentTime(time);
    
    if (audioUrl && audioRef.current) {
      audioRef.current.currentTime = time;
    } else if (videoRef.current) {
      videoRef.current.currentTime = time;
    }
  };

  const handleLoadedMetadata = () => {
    if (videoRef.current) {
      setDuration(videoRef.current.duration);
    }
  };

  const formatTime = (time: number) => {
    const mins = Math.floor(time / 60);
    const secs = Math.floor(time % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="w-full bg-black rounded-xl overflow-hidden shadow-2xl border border-gray-800 relative group">
      
      {/* Video Display */}
      <div className="relative aspect-video bg-black flex justify-center items-center">
        <video 
          ref={videoRef}
          src={videoUrl}
          className="w-full h-full object-contain"
          onLoadedMetadata={handleLoadedMetadata}
          playsInline
        />
        {/* Hidden Audio Element for AI Track */}
        {audioUrl && (
          <audio 
            ref={audioRef} 
            src={audioUrl} 
            onEnded={() => setIsPlaying(false)}
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
            muted={isMuted}
          />
        )}

        {/* Big Play Button Overlay */}
        {!isPlaying && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/40 hover:bg-black/30 transition-colors cursor-pointer" onClick={togglePlay}>
             <div className="w-16 h-16 bg-primary/90 rounded-full flex items-center justify-center pl-1 shadow-lg transform group-hover:scale-110 transition-transform">
               <Play className="text-white fill-white" size={32} />
             </div>
          </div>
        )}
      </div>

      {/* Controls Bar */}
      <div className="bg-slate-900/90 backdrop-blur border-t border-slate-800 p-3 space-y-2">
         {/* Seeker */}
         <div className="relative group/seeker">
            <input 
              type="range" 
              min={0} 
              max={duration || 100} 
              value={currentTime} 
              onChange={handleSeek}
              className="w-full h-1 bg-slate-700 rounded-lg appearance-none cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:bg-primary [&::-webkit-slider-thumb]:rounded-full hover:[&::-webkit-slider-thumb]:scale-125 transition-all"
            />
         </div>

         <div className="flex items-center justify-between">
           <div className="flex items-center gap-4">
             <button onClick={togglePlay} className="text-slate-300 hover:text-white transition-colors">
               {isPlaying ? <Pause size={20} className="fill-current" /> : <Play size={20} className="fill-current" />}
             </button>
             
             <div className="flex items-center gap-2 group/vol">
               <button onClick={() => setIsMuted(!isMuted)} className="text-slate-300 hover:text-white">
                 {isMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
               </button>
             </div>

             <div className="text-xs font-mono text-slate-400">
               {formatTime(currentTime)} / {formatTime(duration)}
             </div>
           </div>
           
           {audioUrl && (
              <div className="flex items-center gap-2 text-xs text-emerald-400 bg-emerald-400/10 px-2 py-1 rounded border border-emerald-400/20">
                <RefreshCw size={12} className="animate-spin-slow" />
                <span>AI Sync Active</span>
              </div>
           )}
         </div>
      </div>
    </div>
  );
};

export default VideoPlayer;