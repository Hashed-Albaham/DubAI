import React from 'react';
import { ProcessingStep } from '../types';
import { Upload, FileAudio, Languages, Mic, CheckCircle, AlertTriangle } from 'lucide-react';

interface StepIndicatorProps {
  currentStep: ProcessingStep;
}

const steps = [
  { id: ProcessingStep.EXTRACTING, label: 'معالجة الصوت', icon: Upload },
  { id: ProcessingStep.TRANSCRIBING, label: 'تحويل للكتابة', icon: FileAudio },
  { id: ProcessingStep.TRANSLATING, label: 'ترجمة', icon: Languages },
  { id: ProcessingStep.SYNTHESIZING, label: 'إنتاج الصوت', icon: Mic },
];

const StepIndicator: React.FC<StepIndicatorProps> = ({ currentStep }) => {
  const getStepStatus = (stepId: ProcessingStep) => {
    if (currentStep === ProcessingStep.ERROR) return 'error';
    if (currentStep === ProcessingStep.READY) return 'completed';
    
    const stepOrder = [
      ProcessingStep.IDLE,
      ProcessingStep.EXTRACTING,
      ProcessingStep.TRANSCRIBING,
      ProcessingStep.TRANSLATING,
      ProcessingStep.SYNTHESIZING,
      ProcessingStep.READY
    ];
    
    const currentIndex = stepOrder.indexOf(currentStep);
    const stepIndex = stepOrder.indexOf(stepId);

    if (currentIndex > stepIndex) return 'completed';
    if (currentIndex === stepIndex) return 'active';
    return 'pending';
  };

  return (
    <div className="w-full py-6">
      <div className="flex items-center justify-between relative max-w-4xl mx-auto">
        {/* Connection Lines */}
        <div className="absolute top-1/2 left-0 w-full h-1 bg-gray-700 -z-10 transform -translate-y-1/2 rounded"></div>
        
        {steps.map((step) => {
          const status = getStepStatus(step.id);
          const Icon = step.icon;
          
          let circleClass = "bg-gray-700 border-gray-600 text-gray-400";
          if (status === 'active') circleClass = "bg-primary border-primary text-white ring-4 ring-primary/20";
          if (status === 'completed') circleClass = "bg-primary border-primary text-white";
          if (currentStep === ProcessingStep.ERROR && status === 'active') circleClass = "bg-red-500 border-red-500 text-white";

          return (
            <div key={step.id} className="flex flex-col items-center gap-2 group">
              <div className={`w-12 h-12 rounded-full border-2 flex items-center justify-center transition-all duration-300 ${circleClass} z-10 bg-inherit`}>
                {status === 'completed' ? <CheckCircle size={20} /> : <Icon size={20} />}
              </div>
              <span className={`text-sm font-medium transition-colors ${status === 'active' || status === 'completed' ? 'text-primary' : 'text-gray-500'}`}>
                {step.label}
              </span>
              {status === 'active' && (
                <span className="absolute -bottom-6 text-xs text-emerald-400 animate-pulse">جاري العمل...</span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default StepIndicator;