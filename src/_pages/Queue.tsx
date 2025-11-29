import React, { useState, useEffect, useRef } from "react"
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter'
import { atomDark } from 'react-syntax-highlighter/dist/esm/styles/prism'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import rehypeRaw from 'rehype-raw'
import mermaid from 'mermaid'
import 'katex/dist/katex.min.css'
import { useQuery } from "react-query"
import { useTranslation } from 'react-i18next'
import {
  Toast,
  ToastTitle,
  ToastDescription,
  ToastVariant,
  ToastMessage
} from "../components/ui/toast"
import { createImageTag } from "../lib/utils"

interface QueueProps {
  // 匹配 App.tsx 和 electron/main.ts 的所有可能视图类型
  setView: React.Dispatch<React.SetStateAction<"queue" | "debug" | "solutions" | "chat">>
}
import { ElectronAPI } from '../types/electron';

const Mermaid = ({ code }: { code: string }) => {
  const [svg, setSvg] = useState<string | null>(null);

  useEffect(() => {
    const renderMermaid = async () => {
      try {
        const id = `mermaid-svg-${Math.random().toString(36).substring(2, 9)}`;
        // The async render returns the svg directly
        const { svg: svgCode } = await mermaid.render(id, code);
        setSvg(svgCode);
      } catch (error) {
        console.error("Error rendering mermaid:", error);
        // You might want to display an error state to the user
        setSvg(`<pre>Error rendering diagram: ${error}</pre>`);
      }
    };
    renderMermaid();
  }, [code]);

  if (!svg) {
    return <div>Loading diagram...</div>;
  }

  return <div dangerouslySetInnerHTML={{ __html: svg }} />;
};

const moveCaretToEnd = (element: HTMLElement) => {
  const range = document.createRange();
  range.selectNodeContents(element);
  range.collapse(false);
  const selection = window.getSelection();
  if (selection) {
    selection.removeAllRanges();
    selection.addRange(range);
  }
};

/**
 * Convert file to base64 string
 */
const fileToBase64 = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
  });
};

/**
 * Create file tag element for non-image files
 */
const createFileTag = (base64Data: string, fileName: string, mimeType: string) => {
  const container = document.createElement('span');
  container.className = 'file-tag relative inline-block mr-2 mb-1 bg-blue-100 rounded-md p-2';
  container.contentEditable = 'false';
  container.setAttribute('data-file', base64Data);
  container.setAttribute('data-filename', fileName);
  container.setAttribute('data-mimetype', mimeType);

  const icon = document.createElement('span');
  icon.className = 'text-lg mr-2';
  icon.innerHTML = getFileIcon(mimeType);

  const fileNameEl = document.createElement('span');
  fileNameEl.className = 'text-sm text-gray-800';
  fileNameEl.textContent = fileName;

  const deleteBtn = document.createElement('button');
  deleteBtn.className = 'ml-2 w-4 h-4 bg-red-500 text-white rounded-full text-xs flex items-center justify-center hover:bg-red-600 transition-colors';
  deleteBtn.innerHTML = '×';
  deleteBtn.title = '删除文件';

  deleteBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    container.remove();
    const inputElement = container.parentElement;
    if (inputElement && inputElement.hasAttribute('contenteditable')) {
      inputElement.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });

  container.appendChild(icon);
  container.appendChild(fileNameEl);
  container.appendChild(deleteBtn);

  return container;
};

/**
 * Get file icon based on mime type
 */
const getFileIcon = (mimeType: string): string => {
  if (mimeType.startsWith('image/')) return '🖼️';
  if (mimeType === 'application/pdf') return '📄';
  if (mimeType.includes('word') || mimeType.includes('document')) return '📝';
  if (mimeType.includes('text')) return '📄';
  if (mimeType.includes('spreadsheet') || mimeType.includes('excel')) return '📊';
  if (mimeType.includes('json') || mimeType.includes('xml')) return '🔧';
  return '📎';
};

/**
 * 解析消息中的图片标签，只提取纯文本和图片数据
 */
const parseMessageContent = (message: string) => {
  const parser = new DOMParser();
  const doc = parser.parseFromString(message, 'text/html');
  const imageTags = doc.querySelectorAll('.image-tag');

  const parts: Array<{type: 'text' | 'image', content: string, src: string, alt: string}> = [];
  let currentText = '';

  const walker = document.createTreeWalker(doc.body, NodeFilter.SHOW_ALL, null);

  let node;
  while (node = walker.nextNode()) {
    const elementNode = node as Element;
    if (Array.from(imageTags).includes(elementNode)) {
      // 如果有积攒的文本，先添加
      if (currentText.trim()) {
        parts.push({type: 'text', content: currentText, src: '', alt: ''});
        currentText = '';
      }

      const img = elementNode.querySelector('img');
      if (img) {
        const alt = elementNode.getAttribute('data-filename') || 'Image';
        const src = img.src;
        parts.push({type: 'image', content: '', src, alt}); // 不显示图片的HTML，只显示图片本身
      }
    } else if (node.nodeType === Node.TEXT_NODE) {
      const textContent = node.textContent?.trim();
      if (textContent) {
        currentText += textContent;
      }
    }
  }

  // 添加最后积攒的文本
  if (currentText.trim()) {
    parts.push({type: 'text', content: currentText, src: '', alt: ''});
  }

  return parts;
};

/**
 * 清理消息文本，移除图片标签但保留其他格式
 */
const cleanMessageForDisplay = (message: string): string => {
  if (!message) return '';

  // 如果消息只包含图片标签，返回空字符串
  if (message.includes('<span class="image-tag">') && message.includes('</span>')) {
    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = message;
    const remainingText = Array.from(tempDiv.children).reduce((text, child) => {
      if (!child.classList.contains('image-tag')) {
        return text + child.outerHTML;
      }
      return text;
    }, tempDiv.textContent || '');

    return remainingText.trim();
  }

  return message;
};

/**
 * 为聊天消息中显示的图片创建带复制功能的组件
 */
const MessageImageTag: React.FC<{ src: string; alt: string; className?: string }> = ({ src, alt, className = '' }) => {
  const [showTooltip, setShowTooltip] = useState(false);

  const handleCopyToClipboard = async () => {
    try {
      // 先清理base64数据，移除data:image部分
      const base64Data = src.replace(/^data:image\/[^;]+;base64,/, '');

      // 创建Blob对象
      const byteString = atob(base64Data);
      const ab = new ArrayBuffer(byteString.length);
      const ia = new Uint8Array(ab);

      for (let i = 0; i < byteString.length; i++) {
        ia[i] = byteString.charCodeAt(i);
      }

      const mimeType = src.match(/^data:image\/([^;]+)/)?.[1] || 'image/png';
      const blob = new Blob([ab], { type: `image/${mimeType}` });

      // 尝试使用Clipboard API写图片Blob
      if (navigator.clipboard && window.ClipboardItem) {
        try {
          const clipboardItem = new ClipboardItem({ [blob.type]: blob });
          await navigator.clipboard.write([clipboardItem]);
        } catch (clipboardError) {
          // 如果ClipboardItem不可用，回退到写base64文本
          await navigator.clipboard.writeText(src);
        }
      } else {
        // 回退：复制完整的base64 URL
        await navigator.clipboard.writeText(src);
      }

      setShowTooltip(true);
      setTimeout(() => setShowTooltip(false), 2000);
    } catch (error) {
      console.error('Failed to copy image to clipboard:', error);
      // 最后的回退：至少复制base64数据
      try {
        await navigator.clipboard.writeText(src);
        setShowTooltip(true);
        setTimeout(() => setShowTooltip(false), 2000);
      } catch (fallbackError) {
        console.error('Fallback copy failed:', fallbackError);
      }
    }
  };

  const handleDownload = () => {
    try {
      const link = document.createElement('a');
      link.href = src.startsWith('data:image/') ? src : `data:image/png;base64,${src}`;
      link.download = alt.replace(/[^a-zA-Z0-9\-_\.]/g, '_'); // 清理文件名
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (error) {
      console.error('Failed to download image:', error);
    }
  };

  return (
    <div className={`relative inline-block mr-2 mb-2 ${className}`}>
      <img
        src={src.startsWith('data:image/') ? src : `data:image/png;base64,${src}`}
        alt={alt}
        className="max-w-48 max-h-48 object-cover rounded cursor-pointer hover:opacity-90 transition-colors border border-gray-200 dark:border-gray-700"
        onError={(e) => {
          console.error('Image failed to load:', src);
          (e.target as HTMLImageElement).style.display = 'none';
        }}
      />
      <div className="absolute bottom-1 right-1 flex gap-1">
        <button
          onClick={handleCopyToClipboard}
          className="bg-black/70 hover:bg-black/90 text-white px-2 py-1 rounded text-xs flex items-center gap-1 transition-colors shadow-md"
          title="复制图片到剪贴板"
        >
          📋
        </button>
        <button
          onClick={handleDownload}
          className="bg-black/70 hover:bg-black/90 text-white px-2 py-1 rounded text-xs flex items-center gap-1 transition-colors shadow-md"
          title="下载图片"
        >
          💾
        </button>
      </div>

      {showTooltip && (
        <div className="absolute -bottom-10 left-1/2 transform -translate-x-1/2 bg-black text-white text-xs px-2 py-1 rounded whitespace-nowrap z-50 shadow-lg">
          ✓ 图片已复制到剪贴板
        </div>
      )}
    </div>
  );
};

const MessageContent: React.FC<{ message: string; hasImages?: boolean; role: string }> = ({ message, hasImages, role }) => {
  // 检查文本是否包含图片URL或base64数据
  const hasImageUrls = /https?:\/\/.+\.(jpg|jpeg|png|gif|webp|svg)|data:image\//.test(message) ||
                      /base64/.test(message);

  if (hasImages || hasImageUrls) {
    // 首先尝试解析消息中的图片标签
    const parsedParts = parseMessageContent(message);
    const hasParsedImages = parsedParts.some(part => part.type === 'image');

    if (hasParsedImages) {
      // 使用解析后的内容渲染，只显示图片，不显示HTML代码
      return (
        <div className="message-content-with-images">
          {parsedParts.map((part, index) => (
            part.type === 'image' ? (
              <MessageImageTag
                key={index}
                src={part.src}
                alt={part.alt}
                className="my-2"
              />
            ) : part.content.trim() && ( // 只显示非空文字
              <div key={index} className="whitespace-pre-wrap">
                {part.content}
              </div>
            )
          )).filter(Boolean) /* 过滤掉空元素 */}
        </div>
      );
    } else if (hasImageUrls) {
      // 处理包含图片URL的markdown文本
      return (
        <div className="message-content-with-images">
          <ReactMarkdown
            remarkPlugins={[remarkGfm, remarkMath]}
            rehypePlugins={[rehypeRaw, rehypeKatex]}
            components={{
              code({ node, className, children, ...props }) {
                const match = /language-(\w+)/.exec(className || '')
                const [copied, setCopied] = useState(false)

                const handleCopy = () => {
                  navigator.clipboard.writeText(String(children)).then(() => {
                    setCopied(true)
                    setTimeout(() => setCopied(false), 2000)
                  })
                }

                if (match && match[1] === 'mermaid') {
                  return <Mermaid code={String(children)} />;
                }

                return match ? (
                  <div className="relative">
                    <button
                      onClick={handleCopy}
                      className="absolute top-2 right-2 p-1 rounded bg-gray-600 hover:bg-gray-700 text-white"
                    >
                      {copied ? 'Copied!' : 'Copy'}
                    </button>
                    <SyntaxHighlighter
                      style={atomDark as any}
                      language={match[1]}
                      PreTag="div"
                    >
                      {String(children).replace(/\n$/, '')}
                    </SyntaxHighlighter>
                  </div>
                ) : (
                  <code className={className} {...props}>
                    {children}
                  </code>
                )
              },
              img({ node, src, alt, ...props }) {
                return (
                  <MessageImageTag
                    src={src || ''}
                    alt={alt || 'Image from response'}
                    className="my-2"
                  />
                );
              }
            }}
          >
            {message}
          </ReactMarkdown>
        </div>
      );
    } else {
      // 不显示HTML标签，但清理后再显示纯文本
      const cleanText = cleanMessageForDisplay(message);
      if (!cleanText.trim()) {
        return (
          <div className="message-content-with-images">
            <div className="text-gray-500 italic">[图片已发送]</div>
          </div>
        );
      }

      return (
        <div className="message-content-with-images">
          <div className="whitespace-pre-wrap">{cleanText}</div>
        </div>
      );
    }
  } else {
    // Regular markdown text without images
    return (
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeRaw, rehypeKatex]}
        components={{
          code({ node, className, children, ...props }) {
            const match = /language-(\w+)/.exec(className || '')
            const [copied, setCopied] = useState(false)

            const handleCopy = () => {
              navigator.clipboard.writeText(String(children)).then(() => {
                setCopied(true)
                setTimeout(() => setCopied(false), 2000)
              })
            }

            if (match && match[1] === 'mermaid') {
              return <Mermaid code={String(children)} />;
            }

            return match ? (
              <div className="relative">
                <button
                  onClick={handleCopy}
                  className="absolute top-2 right-2 p-1 rounded bg-gray-600 hover:bg-gray-700 text-white"
                >
                  {copied ? 'Copied!' : 'Copy'}
                </button>
                <SyntaxHighlighter
                  style={atomDark as any}
                  language={match[1]}
                  PreTag="div"
                        >
                          {String(children).replace(/\n$/, '')}
                        </SyntaxHighlighter>
              </div>
            ) : (
              <code className={className} {...props}>
                {children}
              </code>
            )
          },
          img({ node, src, alt, ...props }) {
            return (
              <MessageImageTag
                src={src || ''}
                alt={alt || 'Image'}
                className="my-2"
              />
            );
          }
        }}
      >
        {message}
      </ReactMarkdown>
    );
  }
};

const Queue: React.FC<QueueProps> = ({ setView }) => {
  const { t } = useTranslation()
  const [toastOpen, setToastOpen] = useState(false)
  const [toastMessage, setToastMessage] = useState<ToastMessage>({
    title: "",
    description: "",
    variant: "neutral"
  })

  const [isTooltipVisible, setIsTooltipVisible] = useState(false)
  const [tooltipHeight, setTooltipHeight] = useState(0)
  const contentRef = useRef<HTMLDivElement>(null)

  const [chatInput, setChatInput] = useState("")
  const [chatMessages, setChatMessages] = useState<{role: "user"|"gemini" | "assistant", text: string, hasImages?: boolean, images?: File[]}[]>([])
  const [attachedImages, setAttachedImages] = useState<File[]>([]) // 存储附加的图片文件
  const [chatLoading, setChatLoading] = useState(false)
  const [isChatOpen, setIsChatOpen] = useState(true) // Default to open (实现默认打开聊天窗口的需求)
  const [isTaskMode, setIsTaskMode] = useState(false) // Track task mode, replacing deep search
  const chatInputRef = useRef<HTMLDivElement>(null)


  const barRef = useRef<HTMLDivElement>(null)



  const showToast = (
    title: string,
    description: string,
    variant: ToastVariant
  ) => {
    setToastMessage({ title, description, variant })
    setToastOpen(true)
  }


  const handleChatSend = async () => {
    const inputElement = chatInputRef.current;
    if (!inputElement) return;

    const textContent = inputElement.textContent?.trim() || '';

    // Placeholder for future Task Mode / Multi-Agent functionality
    if (isTaskMode && textContent) {
      // 1. 显示用户消息
      setChatMessages((msgs) => [...msgs, {
        role: "user",
        text: textContent,
        hasImages: false,
        images: []
      }]);
      setChatLoading(true);

      // 2. 清理输入和附件
      inputElement.innerHTML = '';
      inputElement.dispatchEvent(new Event('input', { bubbles: true }));
      setChatInput("");
      setAttachedImages([]); // Clear attached images after sending

      try {
        // 使用一个新的 IPC 通道启动 Router Agent
        await (window.electronAPI as ElectronAPI).invoke("start-router-agent-task", textContent);
      } catch (err) {
        setChatMessages((msgs) => [...msgs, { role: "assistant", text: t('routerAgentError') + String(err), hasImages: false }]);
      } finally {
        setChatLoading(false);
        setTimeout(() => inputElement.focus(), 100);
      }
      return; // 任务模式下直接返回，跳过常规流程
    }

    // Normal message processing continues below
    const hasImageTags = inputElement.querySelectorAll('.image-tag').length > 0;
    const hasAttachedImages = attachedImages.length > 0;

    // If no content and no images, don't send
    if (!textContent && !hasImageTags && !hasAttachedImages) return;

    // 清理用户消息，只保留纯文本部分，图片通过images字段存储
    const userMessageText = cleanMessageForDisplay(inputElement.innerHTML);
    const hasImagesInMessage = hasImageTags || attachedImages.length > 0;

    // 如果只有图片没有文字，使用描述性消息
    const displayText = userMessageText || (hasImagesInMessage ? '[包含图片]' : '');

    setChatMessages((msgs) => [...msgs, {
      role: "user",
      text: displayText,
      hasImages: hasImagesInMessage,
      images: attachedImages
    }]);
    setChatLoading(true);

    try {
      if (hasAttachedImages || hasImageTags) {
        // Handle image + text content
        let imageToAnalyze = '';

        if (hasAttachedImages) {
          // Use the first attached image
          const file = attachedImages[0];
          const base64Data = await fileToBase64(file);
          // 检查文件大小，如果太大会压缩
          if (file.size > 5 * 1024 * 1024) { // 大于5MB
            showToast('图片过大', '图片文件过大，请选择小于5MB的图片', 'error');
            return;
          }

          // 检查base64数据大小（粗略估计，实际传输会稍大）
          if (base64Data.length > 10 * 1024 * 1024) { // 粗略对应约7-8MB原始数据
            showToast('图片过大', '图片数据太大，请选择质量稍低一点的图片', 'error');
            return;
          }

          imageToAnalyze = base64Data;
        } else if (hasImageTags) {
          // Fallback to existing image tag approach
          const imageBase64 = inputElement.querySelector('.image-tag')?.getAttribute('data-image');
          if (imageBase64) {
            imageToAnalyze = imageBase64.startsWith('data:') ? imageBase64 : `data:image/png;base64,${imageBase64}`;

            // 检查数据大小
            if (imageToAnalyze.length > 10 * 1024 * 1024) {
              showToast('图片过大', '截图数据太大，请重试或选择更小的截图区域', 'error');
              return;
            }
          }
        }

        if (imageToAnalyze) {
          try {
            const response = await (window.electronAPI as ElectronAPI).invoke("analyze-image-file", '', imageToAnalyze, textContent);
            setChatMessages((msgs) => [...msgs, { role: "assistant", text: response.text, hasImages: false }]);
          } catch (error: any) {
            console.error("图片分析错误:", error);

            // 检查是否是服务器限制引起的错误
            if (error.message && error.message.includes('413')) {
              showToast('图片过大', '图片文件过大，服务器无法处理。请尝试使用更小的图片', 'error');
            } else {
              setChatMessages((msgs) => [...msgs, { role: "assistant", text: "图片分析失败: " + String(error), hasImages: false }]);
            }
          }
        }
      } else {
        // Regular text-only message
        // Pass current chat history for context (excluding the current message we're about to send)
        const historyForContext = chatMessages.map(({ role, text }) => ({
          role: role === "user" ? "user" : "assistant",
          content: text
        }));

        const response = await (window.electronAPI as ElectronAPI).invoke("llm-chat", textContent, historyForContext);
        setChatMessages((msgs) => [...msgs, { role: "assistant", text: response, hasImages: false }]);
      }

      // Clear input and attachments
      inputElement.innerHTML = '';
      inputElement.dispatchEvent(new Event('input', { bubbles: true }));
      setChatInput("");
      setAttachedImages([]); // Clear attached images after sending

    } catch (err) {
      setChatMessages((msgs) => [...msgs, { role: "assistant", text: "Error: " + String(err), hasImages: false }]);
    } finally {
      setChatLoading(false);
      setTimeout(() => inputElement.focus(), 100);
    }
  }

  // Load chat history from localStorage on component mount
  useEffect(() => {
    const savedHistory = localStorage.getItem('wingman-chat-history')
    if (savedHistory) {
      try {
        const parsedHistory = JSON.parse(savedHistory)
        setChatMessages(parsedHistory)
      } catch (error) {
        console.error('Error loading chat history:', error)
      }
    }
  }, [])

  // Save chat history to localStorage whenever it changes
  useEffect(() => {
    if (chatMessages.length > 0) {
      localStorage.setItem('wingman-chat-history', JSON.stringify(chatMessages))
    }
  }, [chatMessages])

  useEffect(() => {
    const updateDimensions = () => {
      if (contentRef.current) {
        let contentHeight = contentRef.current.scrollHeight
        const contentWidth = contentRef.current.scrollWidth
        if (isTooltipVisible) {
          contentHeight += tooltipHeight
        }
        (window.electronAPI as ElectronAPI).updateContentDimensions({
          width: contentWidth,
          height: contentHeight
        })
      }
    }

    const resizeObserver = new ResizeObserver(updateDimensions)
    if (contentRef.current) {
      resizeObserver.observe(contentRef.current)
    }
    updateDimensions()

    const cleanupFunctions = [
      (window.electronAPI as ElectronAPI).onResetView(() => {}), // No need to refetch removed queue
      (window.electronAPI as ElectronAPI).onSolutionError((error: string) => {
        showToast(
         t('processingFailed'),
         t('errorProcessingScreenshots'),
         "error"
       )
        setView("queue")
        console.error("Processing error:", error)
      }),
      (window.electronAPI as ElectronAPI).onProcessingNoScreenshots(() => {
        showToast(
         t('noScreenshots'),
         t('noScreenshotsToProcess'),
         "neutral"
       )
      })
    ]

    // 监听 Router Agent 的多轮消息输出
    const cleanupRouterMessageListener = (window.electronAPI as ElectronAPI).onRouterAgentMessage((message: string) => {
      // Agent 消息被视为 "assistant" 角色，可以即时显示
      setChatMessages((msgs) => {
        // 检查最后一条消息是否是 Agent 正在思考的标志
        const lastMsg = msgs[msgs.length - 1];
        if (lastMsg && lastMsg.role === "assistant" && lastMsg.text.endsWith("...")) {
          // 如果是，更新这条消息（模拟流式输出）
          return [...msgs.slice(0, -1), { role: "assistant", text: lastMsg.text + "\n\n" + message, hasImages: false }];
        }
        // 否则，添加一条新消息
        return [...msgs, { role: "assistant", text: message, hasImages: false }];
      });
    });
    cleanupFunctions.push(cleanupRouterMessageListener);


    return () => {
      resizeObserver.disconnect()
      cleanupFunctions.forEach((cleanup) => cleanup())
    }
  }, [isTooltipVisible, tooltipHeight, t])

  useEffect(() => {
    mermaid.initialize({ startOnLoad: true, theme: 'dark' });
  }, [])

  // Removed screenshot-to-input flow (Ctrl+H feature)
  useEffect(() => {
    // Return empty cleanup function as no listeners are registered here anymore
    return () => {};
  }, [isChatOpen]);

  const handleTooltipVisibilityChange = (visible: boolean, height: number) => {
    setIsTooltipVisible(visible)
    setTooltipHeight(height)
  }

  const handleChatToggle = () => {
    setIsChatOpen(!isChatOpen)
  }

  const toggleTaskMode = () => {
    setIsTaskMode(!isTaskMode);
  };


  return (
    <div
      ref={barRef}
      style={{
        position: "relative",
        width: "100%",
        pointerEvents: "auto"
      }}
      className="select-none"
    >
      <div className="bg-transparent w-full">
        <div className="px-2 py-1">
          <Toast
            open={toastOpen}
            onOpenChange={setToastOpen}
            variant={toastMessage.variant}
            duration={3000}
          >
            <ToastTitle>{toastMessage.title}</ToastTitle>
            <ToastDescription>{toastMessage.description}</ToastDescription>
          </Toast>
          <div className="w-fit">
          </div>


          {/* Conditional Chat Interface */}
          {isChatOpen && (
            <div className="mt-4 w-full mx-auto liquid-glass chat-container p-4 flex flex-col" style={{ position: 'relative', zIndex: 1 }}>
            {/* Chat History Clear Button */}
            {chatMessages.length > 0 && (
              <div className="flex justify-between items-center mb-2">
                <span className="text-xs text-gray-600">Chat History ({chatMessages.length} messages)</span>
                <button
                  onClick={() => {
                    setChatMessages([]);
                    localStorage.removeItem('wingman-chat-history');
                  }}
                  className="text-xs px-2 py-1 bg-red-500/20 hover:bg-red-500/30 text-red-400 rounded border border-red-500/30 transition-colors"
                >
                  Clear History
                </button>
              </div>
            )}
            <div className="flex-1 overflow-y-auto mb-3 p-3 rounded-lg bg-white/10 backdrop-blur-md max-h-64 min-h-[120px] glass-content border border-white/20 shadow-lg">
              {chatMessages.length === 0 ? (
                <div className="text-sm text-gray-600 text-center mt-8">
                  💬 {t('chatWithAIAssistant')}
                  <br />
                </div>
              ) : (
                chatMessages.map((msg, idx) => (
                  <div
                    key={idx}
                    className={`w-full flex ${msg.role === "user" ? "justify-end" : "justify-start"} mb-3 group`}
                  >
                    <div className="relative group">
                      <div
                        className={`max-w-[70%] px-3 py-1.5 rounded-xl text-xs shadow-md backdrop-blur-sm border prose prose-sm dark:prose-invert ${
                          msg.role === "user"
                            ? "bg-gray-700/80 text-gray-100 ml-12 border-gray-600/40 theme-dark:bg-gray-700 theme-dark:text-gray-100 theme-light:bg-gray-200 theme-light:text-gray-800"
                            : "bg-white/85 text-gray-700 mr-12 border-gray-200/50 theme-dark:bg-gray-800 theme-dark:text-gray-200 theme-light:bg-white theme-light:text-gray-800"
                        }`}
                        style={{ wordBreak: "break-word", lineHeight: "1.4" }}
                      >
                        <MessageContent
                          message={msg.text}
                          hasImages={msg.hasImages}
                          role={msg.role}
                        />

                        {/* Action buttons container with hover and focus states */}
                        <div className={`absolute -bottom-8 ${msg.role === "user" ? "right-1" : "left-1"} opacity-0 group-hover:opacity-100 hover:opacity-100 transition-all duration-300 delay-100 ease-out bg-gray-800/90 backdrop-blur-md rounded-full px-2 py-1 flex gap-0.5 shadow-lg border border-white/10`}>
                          <button
                            onClick={() => {
                              navigator.clipboard.writeText(msg.text.replace(/<[^>]*>/g, '')).then(() => {
                                showToast("Copied", "Message copied to clipboard", "success");
                              });
                            }}
                            className="text-blue-400 hover:text-blue-300 text-xs hover:bg-white/10 rounded p-0.5 transition-colors"
                            title="复制消息"
                          >
                            📋
                          </button>
                          {msg.role === "user" && (
                            <button
                              onClick={() => {
                                // Put message back in input box for editing
                                if (chatInputRef.current) {
                                  chatInputRef.current.innerHTML = msg.text;
                                  setChatInput(msg.text);
                                }
                                // Remove this message and all subsequent messages from history
                                const newMessages = chatMessages.slice(0, idx);
                                setChatMessages(newMessages);
                                // Focus input
                                setTimeout(() => chatInputRef.current?.focus(), 100);
                              }}
                              className="text-green-400 hover:text-green-300 text-xs hover:bg-white/10 rounded p-0.5 transition-colors"
                              title="重新编辑消息"
                            >
                              ✏️
                            </button>
                          )}
                          <button
                            onClick={() => {
                              const newMessages = chatMessages.filter((_, i) => i !== idx);
                              setChatMessages(newMessages);
                            }}
                            className="text-red-400 hover:text-red-300 text-xs hover:bg-white/10 rounded p-0.5 transition-colors"
                            title="删除消息"
                          >
                            🗑️
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )}
              {chatLoading && (
                <div className="flex justify-start mb-3">
                  <div className="bg-white/85 text-gray-600 px-3 py-1.5 rounded-xl text-xs backdrop-blur-sm border border-gray-200/50 shadow-md mr-12">
                    <span className="inline-flex items-center">
                      <span className="animate-pulse text-gray-400">●</span>
                      <span className="animate-pulse animation-delay-200 text-gray-400">●</span>
                      <span className="animate-pulse animation-delay-400 text-gray-400">●</span>
                      <span className="ml-2">{t('assistantIsThinking')}</span>
                    </span>
                  </div>
                </div>
              )}
            </div>
            <form
              className="flex gap-2 items-center glass-content"
              onSubmit={e => {
                e.preventDefault();
                handleChatSend();
              }}
            >
              {/* File upload button */}
              <input
                type="file"
                id="file-upload"
                multiple
                accept="image/*,.txt,.pdf,.doc,.docx,.json,.xml,.csv,.xlsx,.xls"
                className="hidden"
                onChange={async (e) => {
                  const files = Array.from(e.target.files || []);
                  for (const file of files) {
                    if (file.type.startsWith('image/')) {
                      // Handle image files with existing logic
                      const reader = new FileReader();
                      reader.onload = async (event) => {
                        const base64 = event.target?.result as string;
                        if (base64 && chatInputRef.current) {
                          const imageTag = createImageTag(base64, file.name);
                          chatInputRef.current.appendChild(imageTag);
                          chatInputRef.current.dispatchEvent(new Event('input', { bubbles: true }));
                        }
                      };
                      reader.readAsDataURL(file);
                    } else {
                      // Handle other file types
                      const cleanBase64 = await fileToBase64(file);
                      if (cleanBase64 && chatInputRef.current) {
                        const fileTag = createFileTag(cleanBase64, file.name, file.type);
                        chatInputRef.current.appendChild(fileTag);
                        chatInputRef.current.dispatchEvent(new Event('input', { bubbles: true }));
                      }
                    }
                  }
                  // Clear input
                  e.target.value = '';
                }}
              />
              <label
                htmlFor="file-upload"
                className="cursor-pointer p-2 text-gray-500 hover:text-gray-700 hover:bg-white/10 rounded transition-colors"
                title="上传文件"
              >
                📎
              </label>
              <button
                type="button"
                onClick={toggleTaskMode}
                disabled={chatLoading}
                className={`p-2 text-xs rounded-lg border flex items-center justify-center transition-all duration-200 backdrop-blur-sm shadow-lg disabled:opacity-50 ${
                  isTaskMode
                    ? 'bg-yellow-500/80 hover:bg-yellow-600/80 border-yellow-400/60 text-white'
                    : 'bg-blue-600/80 hover:bg-blue-700/80 border-blue-500/60 theme-dark:bg-blue-700 theme-dark:hover:bg-600 theme-light:bg-blue-200 theme-light:hover:bg-blue-300 text-white'
                }`}
                title={isTaskMode ? "任务模式 - 点击关闭" : "普通聊天模式 - 点击开启任务模式"}
              >
                <span className="ml-1 text-xs">{isTaskMode ? t('taskModeOn') : t('taskModeOff')}</span>
              </button>
              <div
                ref={chatInputRef}
                className="flex-1 rounded-lg px-3 py-2 bg-white/25 backdrop-blur-md text-gray-800 placeholder-gray-500 text-xs focus:outline-none focus:ring-1 focus:ring-gray-400/60 border border-white/40 shadow-lg transition-all duration-200 min-h-[32px] max-h-32 overflow-y-auto theme-dark:bg-gray-800 theme-dark:text-white theme-dark:placeholder-gray-400 theme-light:bg-white theme-light:text-black theme-light:placeholder-gray-500"
                contentEditable={!chatLoading}
                suppressContentEditableWarning={true}
                onInput={(e) => {
                  const content = e.currentTarget.textContent || '';
                  setChatInput(content);

                  // Reset placeholder if not empty
                  if (content.trim() && e.currentTarget.innerHTML.includes('pointer-events-none')) {
                    const placeholders = e.currentTarget.querySelectorAll('.pointer-events-none');
                    placeholders.forEach(p => p.remove());
                  }
                }}
                onFocus={(e) => {
                  e.currentTarget.classList.add('ring-1', 'ring-gray-400/60');
                  // Clear placeholder text when focused
                  const placeholders = e.currentTarget.querySelectorAll('.pointer-events-none');
                  placeholders.forEach(p => p.remove());

                  // Removed: Input focus notification - simplified per reference project
                  // Reference project does not use input focus state management
                }}
                onBlur={(e) => {
                  e.currentTarget.classList.remove('ring-1', 'ring-gray-400/60');
                  // Restore placeholder if empty and no images
                  const target = e.currentTarget;
                  if (target.textContent?.trim() === '' && !target.querySelector('.image-tag')) {
                    if (!target.querySelector('.pointer-events-none')) {
                      const placeholder = document.createElement('span');
                      placeholder.className = 'pointer-events-none text-gray-500';
                      placeholder.textContent = t('typeYourMessage') || 'Type your message...';
                      target.appendChild(placeholder);
                    }
                  }

                  // Removed: Input blur notification - simplified per reference project
                  // Reference project does not use input focus state management
                }}
                onCompositionStart={(e) => {
                  // Mark that IME input is in progress
                  e.currentTarget.setAttribute('data-composing', 'true');
                  e.stopPropagation();
                }}
                onCompositionUpdate={(e) => {
                  // Handle IME composition updates
                  e.currentTarget.setAttribute('data-composing', 'true');
                  e.stopPropagation();
                }}
                onCompositionEnd={(e) => {
                  // Mark composition end and update content
                  const target = e.currentTarget;
                  target.removeAttribute('data-composing');

                  const content = target.textContent || '';
                  setTimeout(() => setChatInput(content), 0);

                  e.stopPropagation();
                }}
                onKeyDown={(e) => {
                  const isComposing = !!e.currentTarget.getAttribute('data-composing');

                  // Handle Enter key
                  if (e.key === 'Enter' && !isComposing) {
                    if (e.ctrlKey || e.metaKey || e.shiftKey) {
                      // Ctrl+Enter, Ctrl+Enter, Shift+Enter: all add line breaks
                      e.preventDefault();
                      const target = e.currentTarget as HTMLElement;
                      const selection = window.getSelection();
                      if (selection && selection.rangeCount > 0) {
                        const range = selection.getRangeAt(0);
                        const br = document.createElement('br');
                        range.insertNode(br);
                        // Move cursor after the inserted br
                        range.setStartAfter(br);
                        range.setEndAfter(br);
                        selection.removeAllRanges();
                        selection.addRange(range);
                      }
                      return;
                    } else {
                      // Enter: send message
                      e.preventDefault();
                      handleChatSend();
                      return;
                    }
                  }

                  // Allow Escape to blur the input without sending (optional)
                  if (e.key === 'Escape') {
                    e.currentTarget.blur();
                    return;
                  }
                  // Handle Backspace/Delete with images
                  if (e.key === 'Backspace' || e.key === 'Delete') {
                    const target = e.currentTarget;
                    const selection = window.getSelection();
                    if (!selection || selection.rangeCount === 0) return;

                    const range = selection.getRangeAt(0);
                    const startContainer = range.startContainer;

                    // Check if cursor is near an image tag for deletion
                    if (startContainer.nodeType === Node.TEXT_NODE && startContainer.textContent === '') {
                      const previousSibling = startContainer.previousSibling;
                      if (previousSibling && previousSibling instanceof Element && previousSibling.classList?.contains('image-tag')) {
                        e.preventDefault();
                        previousSibling.remove();

                        // Update input state after removing image
                        const updatedContent = target.textContent || '';
                        setTimeout(() => setChatInput(updatedContent), 0);
                        return;
                      }
                    }
                  }

                  // Prevent unnecessary actions during IME composition
                  if (e.currentTarget.hasAttribute('data-composing')) {
                    e.stopPropagation();
                  }
                }}
              />
              <button
                type="submit"
                className="p-2 rounded-lg bg-gray-600/80 hover:bg-gray-700/80 border border-gray-500/60 flex items-center justify-center transition-all duration-200 backdrop-blur-sm shadow-lg disabled:opacity-50 theme-dark:bg-gray-700 theme-dark:hover:bg-gray-600 theme-light:bg-gray-200 theme-light:hover:bg-gray-300"
                disabled={chatLoading}
                tabIndex={-1}
                aria-label="Send"
              >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="white" className="w-4 h-4">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 19.5l15-7.5-15-7.5v6l10 1.5-10 1.5v6z" />
                </svg>
              </button>
            </form>
          </div>
          )}
        </div>
        {/* QueueCommands 组件已移除，以隐藏菜单栏 */}
      </div>
    </div>
  )
}

export default Queue
