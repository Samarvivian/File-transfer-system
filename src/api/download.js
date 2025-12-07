/**
 * 文件下载 API 服务
 * 支持断点续传、进度跟踪、哈希校验
 */

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api';

/**
 * 获取文件列表
 * @param {string} uploaderId - 用户ID（可选，传递时仅返回该用户的文件）
 * @returns {Promise<{success: boolean, message: string, data?: Array}>} 文件列表
 */
export async function getFileList(uploaderId = null) {
  try {
    const url = new URL(`${API_BASE_URL}/files`);
    if (uploaderId) {
      url.searchParams.append("uploaderId", uploaderId);
    }

    const response = await fetch(url.toString(), {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${localStorage.getItem("authToken") || ""}`,
      },
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const data = await response.json();
    return {
      success: true,
      message: "获取文件列表成功",
      data: data.files || data,
    };
  } catch (error) {
    console.error("获取文件列表失败:", error);
    return {
      success: false,
      message: error.message || "获取文件列表失败，请重试",
      data: [],
    };
  }
}

/**
 * 获取分享给当前用户的文件列表
 * @param {string} userId - 当前用户ID
 * @returns {Promise<{success: boolean, message: string, data?: Array}>} 分享的文件列表
 */
export async function getSharedFileList(userId) {
  try {
    const response = await fetch(`${API_BASE_URL}/files/shared/with/${userId}`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${localStorage.getItem('authToken') || ''}`,
      },
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const data = await response.json();
    return {
      success: true,
      message: '获取分享文件列表成功',
      data: data.files || data,
    };
  } catch (error) {
    console.error('获取分享文件列表失败:', error);
    return {
      success: false,
      message: error.message || '获取分享文件列表失败，请重试',
      data: [],
    };
  }
}

/**
 * 下载加密文件（支持断点续传）
 * @param {string} fileId - 文件ID
 * @param {Object} options - 下载选项
 * @param {number} options.startByte - 起始字节位置（用于断点续传）
 * @param {Function} options.onProgress - 下载进度回调函数 (loaded: number, total: number, progress: number) => void
 * @param {Function} options.onChunk - 数据块回调函数 (chunk: Uint8Array) => void
 * @returns {Promise<{success: boolean, message: string, data?: {file: Blob, metadata: Object}}>} 下载结果
 */
export async function downloadEncryptedFile(fileId, options = {}) {
  const { startByte = 0, onProgress = null, onChunk = null } = options;

  try {
    const xhr = new XMLHttpRequest();

    return new Promise((resolve, reject) => {
      // 监听下载进度
      if (onProgress) {
        xhr.addEventListener('progress', (e) => {
          if (e.lengthComputable) {
            const total = e.total + startByte;
            const loaded = e.loaded + startByte;
            const progress = (loaded / total) * 100;
            onProgress(loaded, total, progress);
          }
        });
      }

      // 监听数据接收
      if (onChunk) {
        xhr.addEventListener('progress', (e) => {
          if (xhr.response && xhr.response.byteLength > 0) {
            const responseArray = new Uint8Array(xhr.response);
            const newChunk = responseArray.slice(startByte);
            if (newChunk.length > 0) {
              onChunk(newChunk);
            }
          }
        });
      }

      // 监听完成事件
      xhr.addEventListener('load', () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            // 获取响应类型
            const contentType = xhr.getResponseHeader('Content-Type');
            
            // 如果是 JSON 响应，解析为元数据
            if (contentType && contentType.includes('application/json')) {
              const response = JSON.parse(xhr.responseText);
              resolve({
                success: true,
                message: '下载成功',
                data: response,
              });
            } else {
              // 二进制响应，转换为 Blob
              const blob = new Blob([xhr.response], { type: 'application/octet-stream' });
              const rawFileName = xhr.getResponseHeader('X-File-Name') || `file-${fileId}`;
              const metadata = {
                fileId: fileId,
                fileName: decodeURIComponent(rawFileName),
                fileSize: parseInt(xhr.getResponseHeader('Content-Length') || '0'),
                encryptedSessionKey: xhr.getResponseHeader('X-Encrypted-Session-Key') || '',
                iv: xhr.getResponseHeader('X-IV') || '',
                fileHash: xhr.getResponseHeader('X-File-Hash') || '',
                uploadTime: xhr.getResponseHeader('X-Upload-Time') || '',
              };

              resolve({
                success: true,
                message: '下载成功',
                data: {
                  file: blob,
                  metadata: metadata,
                },
              });
            }
          } catch (error) {
            reject({
              success: false,
              message: `解析响应失败: ${error.message}`,
            });
          }
        } else if (xhr.status === 206) {
          // 部分内容（断点续传）
          const blob = new Blob([xhr.response], { type: 'application/octet-stream' });
          const rawFileName = xhr.getResponseHeader('X-File-Name') || `file-${fileId}`;
          const metadata = {
            fileId: fileId,
            fileName: decodeURIComponent(rawFileName),
            fileSize: parseInt(xhr.getResponseHeader('Content-Range')?.split('/')[1] || '0'),
            encryptedSessionKey: xhr.getResponseHeader('X-Encrypted-Session-Key') || '',
            iv: xhr.getResponseHeader('X-IV') || '',
            fileHash: xhr.getResponseHeader('X-File-Hash') || '',
            uploadTime: xhr.getResponseHeader('X-Upload-Time') || '',
          };

          resolve({
            success: true,
            message: '下载成功（断点续传）',
            data: {
              file: blob,
              metadata: metadata,
              isPartial: true,
              startByte: startByte,
            },
          });
        } else {
          reject({
            success: false,
            message: `下载失败：${xhr.status} ${xhr.statusText}`,
          });
        }
      });

      // 监听错误事件
      xhr.addEventListener('error', () => {
        reject({
          success: false,
          message: '网络错误，下载失败',
        });
      });

      // 监听中止事件
      xhr.addEventListener('abort', () => {
        reject({
          success: false,
          message: '下载已取消',
        });
      });

      // 发送请求
      xhr.open('GET', `${API_BASE_URL}/files/${fileId}/download`);
      xhr.responseType = 'arraybuffer';

      // 设置请求头
      const token = localStorage.getItem('authToken');
      if (token) {
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      }

      // 如果支持断点续传，设置 Range 请求头
      if (startByte > 0) {
        xhr.setRequestHeader('Range', `bytes=${startByte}-`);
      }

      xhr.send();
    });
  } catch (error) {
    console.error('下载文件失败:', error);
    return {
      success: false,
      message: error.message || '下载失败，请重试',
    };
  }
}

/**
 * 获取文件元数据（不下载文件内容）
 * @param {string} fileId - 文件ID
 * @returns {Promise<{success: boolean, message: string, data?: Object}>} 文件元数据
 */
export async function getFileMetadata(fileId) {
  try {
    const response = await fetch(`${API_BASE_URL}/files/${fileId}`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${localStorage.getItem('authToken') || ''}`,
      },
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const data = await response.json();
    return {
      success: true,
      message: '获取文件元数据成功',
      data: data,
    };
  } catch (error) {
    console.error('获取文件元数据失败:', error);
    return {
      success: false,
      message: error.message || '获取文件元数据失败，请重试',
    };
  }
}

/**
 * 模拟获取文件列表（用于测试）
 * @returns {Promise<{success: boolean, message: string, data?: Array}>} 文件列表
 */
export async function mockGetFileList() {
  // 模拟延迟
  await new Promise(resolve => setTimeout(resolve, 500));

  const mockFiles = [
    {
      fileId: 'mock-file-1',
      fileName: 'test-document.pdf',
      fileSize: 1024 * 512, // 512 KB
      uploadTime: new Date(Date.now() - 86400000).toISOString(), // 1天前
      encryptedSessionKey: 'mock-encrypted-key-1',
      iv: 'mock-iv-1',
      fileHash: 'a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6q7r8s9t0u1v2w3x4y5z6',
    },
    {
      fileId: 'mock-file-2',
      fileName: 'important-data.txt',
      fileSize: 1024 * 1024 * 2, // 2 MB
      uploadTime: new Date(Date.now() - 172800000).toISOString(), // 2天前
      encryptedSessionKey: 'mock-encrypted-key-2',
      iv: 'mock-iv-2',
      fileHash: 'b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6q7r8s9t0u1v2w3x4y5z6a1',
    },
    {
      fileId: 'mock-file-3',
      fileName: 'secret-image.png',
      fileSize: 1024 * 1024 * 5, // 5 MB
      uploadTime: new Date(Date.now() - 259200000).toISOString(), // 3天前
      encryptedSessionKey: 'mock-encrypted-key-3',
      iv: 'mock-iv-3',
      fileHash: 'c3d4e5f6g7h8i9j0k1l2m3n4o5p6q7r8s9t0u1v2w3x4y5z6a1b2',
    },
  ];

  return {
    success: true,
    message: '获取文件列表成功！（模拟）',
    data: mockFiles,
  };
}

/**
 * 模拟下载加密文件（用于测试）
 * @param {string} fileId - 文件ID
 * @param {Object} options - 下载选项
 * @param {number} options.startByte - 起始字节位置（用于断点续传）
 * @param {Function} options.onProgress - 下载进度回调函数
 * @returns {Promise<{success: boolean, message: string, data?: {file: Blob, metadata: Object}}>} 下载结果
 */
export async function mockDownloadEncryptedFile(fileId, options = {}) {
  const { startByte = 0, onProgress = null } = options;

  // 模拟文件数据（随机字节）
  const fileSize = 1024 * 512; // 512 KB
  const encryptedData = new Uint8Array(fileSize);
  crypto.getRandomValues(encryptedData);

  // 模拟下载进度
  return new Promise((resolve) => {
    let loaded = startByte;
    const chunkSize = 8192; // 8 KB per chunk
    const chunks = [];

    const downloadInterval = setInterval(() => {
      if (loaded < fileSize) {
        const remaining = fileSize - loaded;
        const currentChunkSize = Math.min(chunkSize, remaining);
        const chunk = encryptedData.slice(loaded, loaded + currentChunkSize);
        chunks.push(chunk);
        loaded += currentChunkSize;

        // 调用进度回调
        if (onProgress) {
          onProgress(loaded, fileSize, (loaded / fileSize) * 100);
        }
      } else {
        clearInterval(downloadInterval);

        // 组合所有块
        const fullData = new Uint8Array(fileSize);
        let offset = 0;
        for (const chunk of chunks) {
          fullData.set(chunk, offset);
          offset += chunk.length;
        }

        const blob = new Blob([fullData], { type: 'application/octet-stream' });
        const metadata = {
          fileId: fileId,
          fileName: `mock-file-${fileId}.bin`,
          fileSize: fileSize,
          encryptedSessionKey: `mock-encrypted-key-${fileId}`,
          iv: `mock-iv-${fileId}`,
          fileHash: 'a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6q7r8s9t0u1v2w3x4y5z6',
          uploadTime: new Date().toISOString(),
        };

        resolve({
          success: true,
          message: '下载成功！（模拟）',
          data: {
            file: blob,
            metadata: metadata,
            isPartial: startByte > 0,
            startByte: startByte,
          },
        });
      }
    }, 50); // 每 50ms 更新一次
  });
}

/**
 * 删除文件
 * @param {string} fileId - 文件ID
 * @returns {Promise<{success: boolean, message: string}>} 删除结果
 */
export async function deleteFile(fileId) {
  try {
    const authToken = localStorage.getItem('authToken') || '';
    
    if (!authToken) {
      return {
        success: false,
        message: '未找到认证令牌，请重新登录',
      };
    }

    const response = await fetch(`${API_BASE_URL}/files/${fileId}`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${authToken}`,
      },
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.message || `HTTP ${response.status}: ${response.statusText}`);
    }

    const data = await response.json();
    return {
      success: true,
      message: data.message || '文件删除成功',
    };
  } catch (error) {
    console.error('删除文件失败:', error);
    return {
      success: false,
      message: error.message || '删除文件失败，请重试',
    };
  }
}






