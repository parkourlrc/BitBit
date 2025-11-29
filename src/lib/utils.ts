// src/lib/utils.ts

import { type ClassValue, clsx } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * 创建图片标签元素（类似 Cerebr 的实现）
 * @param base64Data - 图片base64数据
 * @param fileName - 文件名
 * @returns HTMLElement - 创建的图片标签
 */
export function createImageTag(base64Data: string, fileName: string = 'screenshot.png') {
  // 创建容器元素
  const container = document.createElement('span');
  container.className = 'image-tag relative inline-block mr-2 mb-1 bg-gray-100 rounded-md p-2';
  container.contentEditable = 'false';
  container.setAttribute('data-image', base64Data);
  container.setAttribute('data-filename', fileName);
  container.title = fileName;

  // 创建缩略图
  const thumbnail = document.createElement('img');
  thumbnail.src = base64Data.startsWith('data:') ? base64Data : `data:image/png;base64,${base64Data}`;
  thumbnail.alt = fileName;
  thumbnail.className = 'w-16 h-16 object-cover rounded cursor-pointer hover:opacity-80 transition-opacity';
  thumbnail.style.maxWidth = '64px';
  thumbnail.style.maxHeight = '64px';

  // 创建按钮容器（添加列布局以避免重叠）
  const buttonContainer = document.createElement('div');
  buttonContainer.className = 'absolute -bottom-6 left-1/2 transform -translate-x-1/2 flex gap-1 bg-black/70 rounded px-1 py-0.5';

  // 创建复制按钮
  const copyBtn = document.createElement('button');
  copyBtn.className = 'w-4 h-4 bg-white/10 hover:bg-white/20 text-white rounded text-xs flex items-center justify-center hover:bg-white/30 transition-colors';
  copyBtn.innerHTML = '📋';
  copyBtn.title = '复制图片到剪贴板';

  // 创建删除按钮
  const deleteBtn = document.createElement('button');
  deleteBtn.className = 'w-4 h-4 bg-red-500/70 hover:bg-red-500/90 text-white rounded text-xs flex items-center justify-center hover:bg-red-600 transition-colors';
  deleteBtn.innerHTML = '×';
  deleteBtn.title = '删除图片';

  // 点击图片显示预览和按钮（优化交互）
  thumbnail.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    console.log('Image clicked:', fileName);
    // 可以在这里添加预览功能
  });

  // 点击复制按钮复制图片数据
  copyBtn.addEventListener('click', async (e) => {
    e.preventDefault();
    e.stopPropagation();

    try {
      const imageData = base64Data.startsWith('data:') ? base64Data : `data:image/png;base64,${base64Data}`;
      await navigator.clipboard.writeText(imageData);

      // 显示成功提示
      copyBtn.innerHTML = '✓';
      copyBtn.className = copyBtn.className.replace('text-white', 'text-green-400');
      setTimeout(() => {
        copyBtn.innerHTML = '📋';
        copyBtn.className = copyBtn.className.replace('text-green-400', 'text-white');
      }, 2000);

    } catch (error) {
      console.error('Failed to copy image to clipboard:', error);
      copyBtn.innerHTML = '✗';
      copyBtn.className = copyBtn.className.replace('text-white', 'text-red-400');
      setTimeout(() => {
        copyBtn.innerHTML = '📋';
        copyBtn.className = copyBtn.className.replace('text-red-400', 'text-white');
      }, 2000);
    }
  });

  // 点击删除按钮删除整个标签
  deleteBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    container.remove();

    // 触发输入事件以更新UI
    const inputElement = container.parentElement;
    if (inputElement && inputElement.hasAttribute('contenteditable')) {
      inputElement.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });

  // 组装元素
  buttonContainer.appendChild(copyBtn);
  buttonContainer.appendChild(deleteBtn);
  container.appendChild(thumbnail);
  container.appendChild(buttonContainer);

  return container;
}
