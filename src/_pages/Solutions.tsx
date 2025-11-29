import React from 'react'
import { Button } from '../components/ui/button'
import { Mic, User, Lightbulb } from 'lucide-react'

interface SolutionsProps {
  setView: React.Dispatch<React.SetStateAction<"queue" | "solutions" | "debug">>
}

const Solutions: React.FC<SolutionsProps> = ({ setView }) => {
  return (
    <div className="flex flex-col h-full w-full bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-900 dark:to-slate-800 p-6">
      {/* 重定向提示 */}
      <div className="liquid-glass rounded-2xl p-8 mb-6 shadow-2xl">
        <div className="text-center">
          <div className="w-20 h-20 bg-gradient-to-br from-blue-500 to-purple-600 rounded-2xl flex items-center justify-center shadow-lg mx-auto mb-4">
            <span className="text-3xl">📢</span>
          </div>
          <h1 className="text-3xl font-bold bg-gradient-to-r from-blue-600 via-purple-600 to-indigo-700 bg-clip-text text-transparent mb-4">
            功能已升级
          </h1>
          <p className="text-slate-600 dark:text-slate-400 mb-6">
            🎉 会议转写功能已集成到便捷工具中，提供更好的用户体验！
          </p>
          <div className="flex justify-center space-x-4">
            <Button
              onClick={() => setView('queue')}
              className="bg-gradient-to-r from-blue-500 to-purple-600 hover:from-blue-600 hover:to-purple-700"
            >
              返回首页使用便捷工具
            </Button>
            <Button
              variant="outline"
              onClick={() => setView('queue')}
              className="hover:bg-slate-100 dark:hover:bg-slate-700"
            >
              查看其他功能
            </Button>
          </div>
        </div>
      </div>

      {/* 原始功能的简要说明 */}
      <div className="grid md:grid-cols-3 gap-6 mb-6">
        <div className="liquid-glass rounded-2xl p-6 text-center shadow-xl">
          <div className="w-12 h-12 bg-gradient-to-br from-green-500 to-emerald-600 rounded-xl flex items-center justify-center mx-auto mb-3">
            <Mic className="w-6 h-6 text-white" />
          </div>
          <h3 className="font-semibold mb-2">实时录音转写</h3>
          <p className="text-sm text-slate-600 dark:text-slate-400">支持实时语音识别，自动转写会议内容</p>
        </div>

        <div className="liquid-glass rounded-2xl p-6 text-center shadow-xl">
          <div className="w-12 h-12 bg-gradient-to-br from-purple-500 to-pink-600 rounded-xl flex items-center justify-center mx-auto mb-3">
            <User className="w-6 h-6 text-white" />
          </div>
          <h3 className="font-semibold mb-2">说话人分离</h3>
          <p className="text-sm text-slate-600 dark:text-slate-400">自动识别不同说话人，智能分类整理</p>
        </div>

        <div className="liquid-glass rounded-2xl p-6 text-center shadow-xl">
          <div className="w-12 h-12 bg-gradient-to-br from-orange-500 to-red-600 rounded-xl flex items-center justify-center mx-auto mb-3">
            <Lightbulb className="w-6 h-6 text-white" />
          </div>
          <h3 className="font-semibold mb-2">AI智能建议</h3>
          <p className="text-sm text-slate-600 dark:text-slate-400">基于会议内容提供智能分析和建议</p>
        </div>
      </div>

      <div className="text-center">
        <p className="text-slate-500 dark:text-slate-400 mb-4">
          请点击上方按钮使用全新升级的便捷工具获得最佳体验
        </p>
        <div className="flex justify-center">
          <Button
            onClick={() => setView('queue')}
            variant="outline"
            className="hover:bg-slate-100 dark:hover:bg-slate-700"
          >
            🔙 返回
          </Button>
        </div>
      </div>
    </div>
  );
};

// Placeholder components to satisfy Debug.tsx imports
interface ContentSectionProps {
  title: string;
  content: React.ReactNode;
  isLoading: boolean;
}

export const ContentSection: React.FC<ContentSectionProps> = ({ title, content, isLoading }) => {
  return <div className="text-white">{title}: {isLoading ? "Loading..." : content}</div>;
};

interface ComplexitySectionProps {
  timeComplexity: string | null;
  spaceComplexity: string | null;
  isLoading: boolean;
}

export const ComplexitySection: React.FC<ComplexitySectionProps> = ({ timeComplexity, spaceComplexity, isLoading }) => {
  return <div className="text-white">Complexity: {isLoading ? "Loading..." : `${timeComplexity}, ${spaceComplexity}`}</div>;
};

export default Solutions