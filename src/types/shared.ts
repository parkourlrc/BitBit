export interface Screenshot {
  id: string
  path: string
  timestamp: number
  thumbnail: string // Base64 thumbnail
}

// Message 接口定义，用于聊天记录
export interface Message {
  role: 'user' | 'assistant';
  content: string; // 可以是文本或截图路径
}

