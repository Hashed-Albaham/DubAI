import React, { useState, useRef, useEffect } from 'react';
import { Upload, Mic, Play, Download, RefreshCw, Settings, AlertCircle, Clock, Check, FileVideo, Youtube, Wand2, Globe, X, HelpCircle, FileText, User, Users } from 'lucide-react';
import StepIndicator from './components/StepIndicator';
import VideoPlayer from './components/VideoPlayer';
import { extractAudioFromVideo } from './services/audioUtils';
import { transcribeAudio, translateSegments, generateMultiSpeakerSpeech } from './services/geminiService';
import { ProcessingStep, VoiceName, AVAILABLE_VOICES, TranscriptSegment, SpeakerVoiceMap } from './types';

const LANGUAGES = [
  { code: 'ar', name: 'العربية (Arabic)' },
  { code: 'en', name: 'English' },
  { code: 'es', name: 'Español (Spanish)' },
  { code: 'fr', name: 'Français (French)' },
  { code: 'de', name: 'Deutsch (German)' },
  { code: 'ja', name: '日本語 (Japanese)' },
];

export default function App() {
  // Input State
  const [activeTab, setActiveTab] = useState<'upload' | 'url'>('upload');
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string>('');
  const [youtubeUrl, setYoutubeUrl] = useState('');

  // Configuration State
  const [targetLang, setTargetLang] = useState('العربية (Arabic)');
  
  // Data State
  const [segments, setSegments] = useState<TranscriptSegment[]>([]);
  const [speakerVoiceMap, setSpeakerVoiceMap] = useState<SpeakerVoiceMap>({});
  const [generatedAudioUrl, setGeneratedAudioUrl] = useState<string | null>(null);
  
  // Processing State
  const [step, setStep] = useState<ProcessingStep>(ProcessingStep.IDLE);
  const [error, setError] = useState<string | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  
  // Player State
  const [syncOffset, setSyncOffset] = useState(0);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setVideoFile(file);
      setVideoUrl(URL.createObjectURL(file));
      setGeneratedAudioUrl(null);
      setStep(ProcessingStep.IDLE);
      setError(null);
      setSegments([]);
      setSpeakerVoiceMap({});
    }
  };

  // Helper to assign voices automatically based on speaker names or round-robin
  const autoAssignVoices = (detectedSegments: TranscriptSegment[]): SpeakerVoiceMap => {
    const uniqueSpeakers = Array.from(new Set(detectedSegments.map(s => s.speaker)));
    const newMap: SpeakerVoiceMap = {};
    
    uniqueSpeakers.forEach((speaker, index) => {
      let assignedVoice = AVAILABLE_VOICES[0].name; // Default fallback

      const lowerSpeaker = speaker.toLowerCase();
      
      // Heuristic: Try to match gender from label
      if (lowerSpeaker.includes('female') || lowerSpeaker.includes('woman') || lowerSpeaker.includes('girl')) {
         const females = AVAILABLE_VOICES.filter(v => v.gender === 'Female');
         assignedVoice = females[index % females.length].name;
      } else if (lowerSpeaker.includes('male') || lowerSpeaker.includes('man') || lowerSpeaker.includes('boy')) {
         const males = AVAILABLE_VOICES.filter(v => v.gender === 'Male');
         assignedVoice = males[index % males.length].name;
      } else {
         // Round robin all voices
         assignedVoice = AVAILABLE_VOICES[index % AVAILABLE_VOICES.length].name;
      }
      
      newMap[speaker] = assignedVoice;
    });

    setSpeakerVoiceMap(newMap);
    return newMap;
  };

  const startDubbing = async () => {
    if (!videoFile) return;

    try {
      setError(null);
      
      // 1. Extract Audio
      setStep(ProcessingStep.EXTRACTING);
      const audioBlob = await extractAudioFromVideo(videoFile);

      // 2. Transcribe & Identify Speakers
      setStep(ProcessingStep.TRANSCRIBING);
      const transcribedSegments = await transcribeAudio(audioBlob);
      setSegments(transcribedSegments);
      
      // Auto Assign Voices
      const initialVoiceMap = autoAssignVoices(transcribedSegments);

      // 3. Translate
      setStep(ProcessingStep.TRANSLATING);
      const translatedSegments = await translateSegments(transcribedSegments, targetLang);
      setSegments(translatedSegments);

      // 4. Synthesize (Initial with auto voices)
      setStep(ProcessingStep.SYNTHESIZING);
      const audioUrl = await generateMultiSpeakerSpeech(translatedSegments, initialVoiceMap);
      setGeneratedAudioUrl(audioUrl);

      setStep(ProcessingStep.READY);
    } catch (err: any) {
      console.error(err);
      setError(err.message || "حدث خطأ غير متوقع أثناء المعالجة");
      setStep(ProcessingStep.ERROR);
    }
  };

  const handleRegenerateAudio = async () => {
    if (segments.length === 0) return;
    try {
      setStep(ProcessingStep.SYNTHESIZING);
      const audioUrl = await generateMultiSpeakerSpeech(segments, speakerVoiceMap);
      setGeneratedAudioUrl(audioUrl);
      setStep(ProcessingStep.READY);
    } catch (err: any) {
      setError(err.message || "فشل في إعادة توليد الصوت");
      setStep(ProcessingStep.ERROR);
    }
  };

  const handleSegmentChange = (index: number, newText: string) => {
    const newSegments = [...segments];
    newSegments[index].translated = newText;
    setSegments(newSegments);
  };

  const handleVoiceChange = (speaker: string, voice: VoiceName) => {
    setSpeakerVoiceMap(prev => ({
      ...prev,
      [speaker]: voice
    }));
  };

  const downloadText = () => {
    const textContent = segments.map(s => `${s.speaker}: ${s.translated}`).join('\n');
    const blob = new Blob([textContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `translation-${targetLang}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const getUniqueSpeakers = () => Array.from(new Set(segments.map(s => s.speaker)));

  return (
    <div className="min-h-screen bg-dark text-slate-100 font-sans selection:bg-primary/30">
      {/* Help Modal */}
      {showHelp && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-paper border border-slate-700 rounded-2xl w-full max-w-lg p-6 shadow-2xl relative">
            <button onClick={() => setShowHelp(false)} className="absolute left-4 top-4 text-slate-400 hover:text-white transition-colors">
              <X size={24} />
            </button>
            <h2 className="text-xl font-bold text-primary mb-6 flex items-center gap-2">
              <HelpCircle />
              دليل الاستخدام
            </h2>
            <div className="space-y-4 text-slate-300 text-sm leading-relaxed">
              <div className="flex gap-3">
                <span className="w-6 h-6 rounded-full bg-slate-700 flex items-center justify-center text-xs font-bold shrink-0">1</span>
                <p>قم برفع ملف فيديو. النظام سيقوم تلقائياً بتحليل الصوت والتعرف على المتحدثين.</p>
              </div>
              <div className="flex gap-3">
                <span className="w-6 h-6 rounded-full bg-slate-700 flex items-center justify-center text-xs font-bold shrink-0">2</span>
                <p>سيتم تعيين أصوات افتراضية لكل متحدث (رجل/امرأة) بناءً على التحليل.</p>
              </div>
              <div className="flex gap-3">
                <span className="w-6 h-6 rounded-full bg-slate-700 flex items-center justify-center text-xs font-bold shrink-0">3</span>
                <p>بعد انتهاء المعالجة، ستظهر لوحة التحكم بالأصوات وقائمة الجمل المترجمة.</p>
              </div>
              <div className="flex gap-3">
                <span className="w-6 h-6 rounded-full bg-slate-700 flex items-center justify-center text-xs font-bold shrink-0">4</span>
                <p>يمكنك تغيير صوت أي متحدث، أو تعديل الترجمة لأي جملة، ثم الضغط على "تحديث الصوت".</p>
              </div>
            </div>
            <div className="mt-6 pt-4 border-t border-slate-700 flex justify-end">
              <button onClick={() => setShowHelp(false)} className="bg-slate-700 hover:bg-slate-600 text-white px-4 py-2 rounded-lg transition-colors">
                فهمت
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <header className="border-b border-slate-800 bg-paper/50 backdrop-blur-md sticky top-0 z-50">
        <div className="container mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-gradient-to-br from-primary to-emerald-700 rounded-lg flex items-center justify-center">
              <Mic className="text-white w-5 h-5" />
            </div>
            <h1 className="text-xl font-bold tracking-tight">DubAI <span className="text-primary">Arabi</span></h1>
          </div>
          <div className="flex items-center gap-4 text-sm text-slate-400">
            <span className="hidden md:inline">دبلجة فيديو متعددة الأصوات</span>
            <div className="h-4 w-px bg-slate-700 hidden md:block"></div>
            <button onClick={() => setShowHelp(true)} className="hover:text-primary transition-colors flex items-center gap-1">
              <HelpCircle size={16} />
              مساعدة
            </button>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 max-w-6xl">
        
        {/* Step Indicator */}
        <div className="mb-8">
          <StepIndicator currentStep={step} />
        </div>

        {/* Error Message */}
        {error && (
          <div className="mb-6 p-4 bg-red-900/20 border border-red-800 rounded-lg flex items-center gap-3 text-red-200 animate-fadeIn">
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
            <p>{error}</p>
          </div>
        )}

        {/* Main Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          {/* Left Column: Configuration & Inputs */}
          <div className={`space-y-6 ${step !== ProcessingStep.IDLE && step !== ProcessingStep.ERROR ? 'lg:col-span-4' : 'lg:col-span-12 max-w-3xl mx-auto w-full'}`}>
            
            {/* Input Section */}
            <div className="bg-paper rounded-2xl border border-slate-700 overflow-hidden shadow-xl">
              <div className="flex border-b border-slate-700">
                <button
                  onClick={() => setActiveTab('upload')}
                  className={`flex-1 py-4 text-sm font-medium flex items-center justify-center gap-2 transition-colors ${activeTab === 'upload' ? 'bg-slate-700/50 text-primary' : 'hover:bg-slate-700/30 text-slate-400'}`}
                >
                  <FileVideo className="w-4 h-4" />
                  رفع ملف
                </button>
                <button
                  onClick={() => setActiveTab('url')}
                  className={`flex-1 py-4 text-sm font-medium flex items-center justify-center gap-2 transition-colors ${activeTab === 'url' ? 'bg-slate-700/50 text-primary' : 'hover:bg-slate-700/30 text-slate-400'}`}
                >
                  <Youtube className="w-4 h-4" />
                  رابط يوتيوب
                </button>
              </div>

              <div className="p-6">
                {activeTab === 'upload' ? (
                  <div 
                    onClick={() => fileInputRef.current?.click()}
                    className={`border-2 border-dashed rounded-xl p-8 flex flex-col items-center justify-center cursor-pointer transition-all ${videoFile ? 'border-primary/50 bg-primary/5' : 'border-slate-600 hover:border-slate-500 hover:bg-slate-700/30'}`}
                  >
                    <input 
                      type="file" 
                      ref={fileInputRef} 
                      className="hidden" 
                      accept="video/*" 
                      onChange={handleFileChange} 
                    />
                    {videoFile ? (
                      <>
                        <FileVideo className="w-12 h-12 text-primary mb-3" />
                        <p className="font-medium text-slate-200">{videoFile.name}</p>
                        <p className="text-xs text-slate-400 mt-1">{(videoFile.size / (1024 * 1024)).toFixed(2)} MB</p>
                      </>
                    ) : (
                      <>
                        <Upload className="w-10 h-10 text-slate-400 mb-3" />
                        <p className="text-slate-300 font-medium">اضغط لرفع فيديو أو اسحب الملف هنا</p>
                        <p className="text-xs text-slate-500 mt-2">MP4, MKV, WEBM حتى 200MB</p>
                      </>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    <label className="text-sm text-slate-400">رابط الفيديو</label>
                    <div className="relative">
                      <input 
                        type="text" 
                        value={youtubeUrl}
                        onChange={(e) => setYoutubeUrl(e.target.value)}
                        placeholder="https://youtube.com/watch?v=..." 
                        className="w-full bg-dark border border-slate-600 rounded-lg px-4 py-3 focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition-all"
                      />
                      <Youtube className="absolute left-3 top-3.5 w-5 h-5 text-slate-500" />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* General Settings Section */}
            <div className="bg-paper rounded-2xl border border-slate-700 p-6 shadow-xl space-y-5">
              <div className="flex items-center gap-2 text-primary font-medium border-b border-slate-700 pb-3">
                <Settings className="w-5 h-5" />
                <h3>إعدادات الدبلجة</h3>
              </div>

              <div className="space-y-2">
                <label className="text-sm text-slate-400">اللغة المستهدفة</label>
                <div className="relative">
                  <select 
                    value={targetLang}
                    onChange={(e) => setTargetLang(e.target.value)}
                    className="w-full bg-dark border border-slate-600 rounded-lg px-4 py-3 appearance-none focus:ring-2 focus:ring-primary outline-none"
                  >
                    {LANGUAGES.map(lang => (
                      <option key={lang.code} value={lang.name}>{lang.name}</option>
                    ))}
                  </select>
                  <Globe className="absolute left-3 top-3.5 w-4 h-4 text-slate-500 pointer-events-none" />
                </div>
              </div>

              {/* Start Button */}
              <button
                onClick={startDubbing}
                disabled={!videoFile || (step !== ProcessingStep.IDLE && step !== ProcessingStep.READY && step !== ProcessingStep.ERROR)}
                className={`w-full py-4 rounded-xl font-bold text-lg flex items-center justify-center gap-2 transition-all shadow-lg shadow-primary/20
                  ${!videoFile 
                    ? 'bg-slate-700 text-slate-500 cursor-not-allowed' 
                    : step === ProcessingStep.IDLE || step === ProcessingStep.READY || step === ProcessingStep.ERROR
                      ? 'bg-primary hover:bg-emerald-600 text-white transform hover:scale-[1.02]' 
                      : 'bg-slate-700 text-slate-300 cursor-wait'
                  }`}
              >
                {step === ProcessingStep.IDLE || step === ProcessingStep.ERROR || step === ProcessingStep.READY ? (
                  <>
                    <Wand2 className="w-5 h-5" />
                    تحليل وابدأ الدبلجة
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-5 h-5 animate-spin" />
                    جاري المعالجة...
                  </>
                )}
              </button>
            </div>

            {/* Speaker Settings (Only after analysis) */}
            {getUniqueSpeakers().length > 0 && (
              <div className="bg-paper rounded-2xl border border-slate-700 p-6 shadow-xl space-y-4 animate-slideUp">
                 <div className="flex items-center gap-2 text-indigo-400 font-medium border-b border-slate-700 pb-3">
                    <Users className="w-5 h-5" />
                    <h3>توزيع الأصوات</h3>
                 </div>
                 <div className="space-y-3">
                    {getUniqueSpeakers().map((speaker: string) => (
                      <div key={speaker} className="flex items-center gap-3 bg-slate-800/50 p-2 rounded-lg">
                         <div className="w-8 h-8 rounded-full bg-indigo-500/20 text-indigo-300 flex items-center justify-center text-xs">
                           <User size={16} />
                         </div>
                         <div className="flex-1 min-w-0">
                           <div className="text-xs text-slate-400 truncate">{speaker}</div>
                         </div>
                         <div className="w-32 sm:w-40">
                            <select 
                              value={speakerVoiceMap[speaker] || VoiceName.Puck}
                              onChange={(e) => handleVoiceChange(speaker, e.target.value as VoiceName)}
                              className="w-full text-xs bg-dark border border-slate-600 rounded px-2 py-1.5 focus:ring-1 focus:ring-primary outline-none"
                            >
                               {AVAILABLE_VOICES.map(v => (
                                 <option key={v.name} value={v.name}>{v.label}</option>
                               ))}
                            </select>
                         </div>
                      </div>
                    ))}
                    <button 
                       onClick={handleRegenerateAudio}
                       className="w-full mt-2 py-2 text-xs bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 rounded-lg flex items-center justify-center gap-2 transition-colors border border-indigo-500/30"
                    >
                      <RefreshCw size={14} />
                      تطبيق تغيير الأصوات
                    </button>
                 </div>
              </div>
            )}
          </div>

          {/* Right Column: Player & Editor */}
          {(step !== ProcessingStep.IDLE || videoUrl) && (
             <div className="lg:col-span-8 space-y-6 animate-slideUp">
               
               {/* Video Player */}
               {videoUrl && (
                 <div className="space-y-4">
                    <VideoPlayer 
                      videoUrl={videoUrl} 
                      audioUrl={generatedAudioUrl} 
                      syncOffset={syncOffset}
                    />
                    
                    {/* Sync Controls & Download */}
                    {step === ProcessingStep.READY && (
                      <div className="bg-paper border border-slate-700 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
                        <div className="flex flex-col sm:flex-row sm:items-center gap-4 w-full sm:w-auto">
                          <div className="flex items-center gap-2 text-slate-400 text-sm">
                            <Clock className="w-4 h-4" />
                            <span>توقيت الصوت:</span>
                          </div>
                          <div className="flex items-center gap-3 dir-ltr">
                            <button 
                              onClick={() => setSyncOffset(prev => Math.max(prev - 0.5, -5))}
                              className="px-3 py-1 bg-slate-700 hover:bg-slate-600 rounded text-xs font-mono transition-colors"
                            >
                              -0.5s
                            </button>
                            <span className="font-mono w-16 text-center text-primary font-bold">
                              {syncOffset > 0 ? '+' : ''}{syncOffset.toFixed(1)}s
                            </span>
                            <button 
                              onClick={() => setSyncOffset(prev => Math.min(prev + 0.5, 5))}
                              className="px-3 py-1 bg-slate-700 hover:bg-slate-600 rounded text-xs font-mono transition-colors"
                            >
                              +0.5s
                            </button>
                          </div>
                        </div>

                        {generatedAudioUrl && (
                          <a
                            href={generatedAudioUrl}
                            download="dubai-arabi-audio.wav"
                            className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white px-5 py-2 rounded-lg font-medium shadow-lg transition-all transform hover:scale-105 ml-auto"
                          >
                            <Download size={18} />
                            <span>تنزيل الصوت</span>
                          </a>
                        )}
                      </div>
                    )}
                 </div>
               )}

               {/* Segment Editor (New List View) */}
               {segments.length > 0 && (step === ProcessingStep.TRANSLATING || step === ProcessingStep.SYNTHESIZING || step === ProcessingStep.READY) && (
                 <div className="bg-paper border border-slate-700 rounded-xl overflow-hidden flex flex-col h-[600px] shadow-2xl">
                    <div className="p-4 border-b border-slate-700 flex items-center justify-between bg-slate-800/50">
                      <div className="flex items-center gap-2">
                        <FileText className="text-primary w-5 h-5" />
                        <h3 className="font-bold text-slate-200">محرر السيناريو</h3>
                      </div>
                      <div className="flex gap-2">
                         <button 
                            onClick={downloadText}
                            className="text-xs bg-slate-700 hover:bg-slate-600 text-slate-300 px-3 py-1.5 rounded-lg flex items-center gap-1 transition-colors"
                          >
                            <Download size={14} />
                            تصدير النص
                          </button>
                         <button 
                            onClick={handleRegenerateAudio}
                            className="text-xs bg-primary hover:bg-emerald-600 text-white px-3 py-1.5 rounded-lg flex items-center gap-1 transition-colors shadow-lg shadow-primary/20"
                          >
                            <RefreshCw size={14} />
                            تحديث الصوت
                          </button>
                      </div>
                    </div>

                    <div className="flex-1 overflow-y-auto p-4 space-y-4 custom-scrollbar bg-dark/30">
                       {segments.map((seg, idx) => (
                         <div key={idx} className="bg-slate-800/40 border border-slate-700/50 rounded-xl p-4 transition-all hover:border-slate-600 hover:bg-slate-800/60">
                            <div className="flex items-center gap-2 mb-2">
                               <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${seg.speaker.toLowerCase().includes('female') ? 'bg-pink-500/20 text-pink-300' : 'bg-blue-500/20 text-blue-300'}`}>
                                 {seg.speaker}
                               </span>
                               <span className="text-xs text-slate-500 mx-1">•</span>
                               <span className="text-xs text-slate-400 font-mono opacity-70 truncate max-w-[200px]" title={speakerVoiceMap[seg.speaker]}>
                                 {AVAILABLE_VOICES.find(v => v.name === speakerVoiceMap[seg.speaker])?.label || speakerVoiceMap[seg.speaker]}
                               </span>
                            </div>
                            
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              {/* Original */}
                              <div className="relative">
                                <div className="absolute right-0 top-0 text-[10px] text-slate-500 bg-slate-800 px-1 rounded">أصل</div>
                                <p className="text-sm text-slate-400 bg-slate-900/50 p-3 rounded-lg border border-transparent min-h-[60px] leading-relaxed">
                                  {seg.original}
                                </p>
                              </div>

                              {/* Translated (Editable) */}
                              <div className="relative">
                                <div className="absolute left-0 top-0 text-[10px] text-primary bg-slate-800 px-1 rounded z-10">ترجمة</div>
                                <textarea
                                  value={seg.translated}
                                  onChange={(e) => handleSegmentChange(idx, e.target.value)}
                                  className="w-full text-sm text-white bg-slate-900 border border-slate-600 focus:border-primary rounded-lg p-3 min-h-[60px] leading-relaxed focus:outline-none focus:ring-1 focus:ring-primary/50 transition-all resize-none"
                                  dir={targetLang.includes('Arabic') ? 'rtl' : 'ltr'}
                                />
                              </div>
                            </div>
                         </div>
                       ))}
                    </div>
                 </div>
               )}

             </div>
          )}
        </div>
      </main>
    </div>
  );
}