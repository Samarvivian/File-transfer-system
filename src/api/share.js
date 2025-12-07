/**
 * 文件分享 API 服务
 * 支持生成一次性安全分享链接、二维码、下载次数/时间限制
 */

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api';

/**
 * 创建文件分享链接
 * @param {string} fileId - 文件ID
 * @param {Object} options - 分享选项
 * @param {number} options.maxDownloads - 最大下载次数（0表示无限制）
 * @param {number} options.expiresIn - 过期时间（秒，0表示永不过期）
 * @param {string} options.recipientPublicKey - 接收方公钥（可选，用于加密分享）
 * @param {string} options.password - 访问密码（可选）
 * @returns {Promise<{success: boolean, message: string, data?: {shareId: string, shareUrl: string, expiresAt: string, maxDownloads: number, remainingDownloads: number}}>} 分享结果
 */
export async function createShareLink(fileId, options = {}) {
  try {
    const {
      maxDownloads = 0,
      expiresIn = 0,
      recipientPublicKey = null,
      password = null,
    } = options;

    const response = await fetch(`${API_BASE_URL}/files/${fileId}/share`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${localStorage.getItem('authToken') || ''}`,
      },
      body: JSON.stringify({
        maxDownloads,
        expiresIn,
        recipientPublicKey,
        password: password ? btoa(password) : null, // Base64编码密码
      }),
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const data = await response.json();
    
    // 构建完整的分享URL
    const baseUrl = window.location.origin;
    const shareUrl = `${baseUrl}/share/${data.shareId}`;

    return {
      success: true,
      message: '分享链接创建成功',
      data: {
        shareId: data.shareId,
        shareUrl: shareUrl,
        expiresAt: data.expiresAt,
        maxDownloads: data.maxDownloads || 0,
        remainingDownloads: data.remainingDownloads || 0,
        createdAt: data.createdAt,
        isEncrypted: !!data.recipientPublicKey,
        hasPassword: !!data.password,
      },
    };
  } catch (error) {
    console.error('创建分享链接失败:', error);
    return {
      success: false,
      message: error.message || '创建分享链接失败，请重试',
    };
  }
}

/**
 * 获取文件分享列表
 * @param {string} fileId - 文件ID（可选，如果提供则只获取该文件的分享链接）
 * @returns {Promise<{success: boolean, message: string, data?: Array}>} 分享列表
 */
export async function getShareList(fileId = null) {
  try {
    const url = fileId 
      ? `${API_BASE_URL}/files/${fileId}/shares`
      : `${API_BASE_URL}/shares`;

    const response = await fetch(url, {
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
      message: '获取分享列表成功',
      data: data.shares || data,
    };
  } catch (error) {
    console.error('获取分享列表失败:', error);
    return {
      success: false,
      message: error.message || '获取分享列表失败，请重试',
      data: [],
    };
  }
}

/**
 * 删除分享链接
 * @param {string} shareId - 分享ID
 * @returns {Promise<{success: boolean, message: string}>} 删除结果
 */
export async function deleteShareLink(shareId) {
  try {
    const response = await fetch(`${API_BASE_URL}/shares/${shareId}`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${localStorage.getItem('authToken') || ''}`,
      },
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    return {
      success: true,
      message: '分享链接已删除',
    };
  } catch (error) {
    console.error('删除分享链接失败:', error);
    return {
      success: false,
      message: error.message || '删除分享链接失败，请重试',
    };
  }
}

/**
 * 获取分享信息（通过分享ID）
 * @param {string} shareId - 分享ID
 * @param {string} password - 访问密码（如果需要）
 * @returns {Promise<{success: boolean, message: string, data?: Object}>} 分享信息
 */
export async function getShareInfo(shareId, password = null) {
  try {
    const response = await fetch(`${API_BASE_URL}/shares/${shareId}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        password: password ? btoa(password) : null,
      }),
    });

    if (!response.ok) {
      if (response.status === 401) {
        return {
          success: false,
          message: '需要访问密码',
          requiresPassword: true,
        };
      }
      if (response.status === 403) {
        return {
          success: false,
          message: '分享链接已过期或达到下载次数限制',
        };
      }
      if (response.status === 404) {
        return {
          success: false,
          message: '分享链接不存在',
        };
      }
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const data = await response.json();
    return {
      success: true,
      message: '获取分享信息成功',
      data: {
        shareId: data.shareId,
        fileId: data.fileId,
        fileName: data.fileName,
        fileSize: data.fileSize,
        expiresAt: data.expiresAt,
        maxDownloads: data.maxDownloads || 0,
        remainingDownloads: data.remainingDownloads || 0,
        createdAt: data.createdAt,
        isEncrypted: !!data.encryptedSessionKey,
        encryptedSessionKey: data.encryptedSessionKey,
        iv: data.iv,
        fileHash: data.fileHash,
        uploadTime: data.uploadTime,
      },
    };
  } catch (error) {
    console.error('获取分享信息失败:', error);
    return {
      success: false,
      message: error.message || '获取分享信息失败，请重试',
    };
  }
}

/**
 * 通过分享链接下载文件
 * @param {string} shareId - 分享ID
 * @param {string} password - 访问密码（如果需要）
 * @param {Object} options - 下载选项
 * @param {Function} options.onProgress - 下载进度回调函数
 * @returns {Promise<{success: boolean, message: string, data?: {file: Blob, metadata: Object}}>} 下载结果
 */
export async function downloadSharedFile(shareId, password = null, options = {}) {
  try {
    const { onProgress = null } = options;

    const xhr = new XMLHttpRequest();

    return new Promise((resolve, reject) => {
      // 监听下载进度
      if (onProgress) {
        xhr.addEventListener('progress', (e) => {
          if (e.lengthComputable) {
            const progress = (e.loaded / e.total) * 100;
            onProgress(e.loaded, e.total, progress);
          }
        });
      }

      // 监听完成事件
      xhr.addEventListener('load', () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            const blob = new Blob([xhr.response], { type: 'application/octet-stream' });
            const metadata = {
              shareId: shareId,
              fileId: xhr.getResponseHeader('X-File-Id') || '',
              fileName: xhr.getResponseHeader('X-File-Name') || `shared-file`,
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
          } catch (error) {
            reject({
              success: false,
              message: `解析响应失败: ${error.message}`,
            });
          }
        } else if (xhr.status === 401) {
          reject({
            success: false,
            message: '需要访问密码',
            requiresPassword: true,
          });
        } else if (xhr.status === 403) {
          reject({
            success: false,
            message: '分享链接已过期或达到下载次数限制',
          });
        } else if (xhr.status === 404) {
          reject({
            success: false,
            message: '分享链接不存在',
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

      // 发送请求
      xhr.open('POST', `${API_BASE_URL}/shares/${shareId}/download`);
      xhr.responseType = 'arraybuffer';

      // 设置请求头
      if (password) {
        xhr.setRequestHeader('X-Share-Password', btoa(password));
      }

      xhr.send();
    });
  } catch (error) {
    console.error('下载分享文件失败:', error);
    return {
      success: false,
      message: error.message || '下载失败，请重试',
    };
  }
}

/**
 * 模拟创建分享链接（用于测试）
 * @param {string} fileId - 文件ID
 * @param {Object} options - 分享选项
 * @returns {Promise<{success: boolean, message: string, data?: Object}>} 分享结果
 */
export async function mockCreateShareLink(fileId, options = {}) {
  // 模拟延迟
  await new Promise(resolve => setTimeout(resolve, 500));

  const {
    maxDownloads = 0,
    expiresIn = 0,
    recipientPublicKey = null,
    password = null,
  } = options;

  // 生成分享ID（随机字符串）
  const shareId = 'share_' + Math.random().toString(36).substring(2, 15);

  // 计算过期时间
  const expiresAt = expiresIn > 0 
    ? new Date(Date.now() + expiresIn * 1000).toISOString()
    : null;

  // 构建完整的分享URL
  const baseUrl = window.location.origin;
  const shareUrl = `${baseUrl}/share/${shareId}`;

  return {
    success: true,
    message: '分享链接创建成功！（模拟）',
    data: {
      shareId: shareId,
      shareUrl: shareUrl,
      expiresAt: expiresAt,
      maxDownloads: maxDownloads,
      remainingDownloads: maxDownloads,
      createdAt: new Date().toISOString(),
      isEncrypted: !!recipientPublicKey,
      hasPassword: !!password,
    },
  };
}

/**
 * 模拟获取分享列表（用于测试）
 * @param {string} fileId - 文件ID（可选）
 * @returns {Promise<{success: boolean, message: string, data?: Array}>} 分享列表
 */
export async function mockGetShareList(fileId = null) {
  // 模拟延迟
  await new Promise(resolve => setTimeout(resolve, 300));

  const mockShares = [
    {
      shareId: 'share_mock_1',
      fileId: fileId || 'mock-file-1',
      shareUrl: `${window.location.origin}/share/share_mock_1`,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(), // 7天后
      maxDownloads: 10,
      remainingDownloads: 7,
      createdAt: new Date(Date.now() - 86400000).toISOString(), // 1天前
      isEncrypted: false,
      hasPassword: false,
    },
    {
      shareId: 'share_mock_2',
      fileId: fileId || 'mock-file-2',
      shareUrl: `${window.location.origin}/share/share_mock_2`,
      expiresAt: null, // 永不过期
      maxDownloads: 5,
      remainingDownloads: 2,
      createdAt: new Date(Date.now() - 172800000).toISOString(), // 2天前
      isEncrypted: true,
      hasPassword: true,
    },
  ];

  return {
    success: true,
    message: '获取分享列表成功！（模拟）',
    data: mockShares,
  };
}

/**
 * 模拟删除分享链接（用于测试）
 * @param {string} shareId - 分享ID
 * @returns {Promise<{success: boolean, message: string}>} 删除结果
 */
export async function mockDeleteShareLink(shareId) {
  // 模拟延迟
  await new Promise(resolve => setTimeout(resolve, 300));

  return {
    success: true,
    message: '分享链接已删除！（模拟）',
  };
}

/**
 * 模拟获取分享信息（用于测试）
 * @param {string} shareId - 分享ID
 * @param {string} password - 访问密码（可选）
 * @returns {Promise<{success: boolean, message: string, data?: Object}>} 分享信息
 */
export async function mockGetShareInfo(shareId, password = null) {
  // 模拟延迟
  await new Promise(resolve => setTimeout(resolve, 300));

  // 模拟密码验证
  if (password === 'wrong') {
    return {
      success: false,
      message: '密码错误',
      requiresPassword: true,
    };
  }

  return {
    success: true,
    message: '获取分享信息成功！（模拟）',
    data: {
      shareId: shareId,
      fileId: 'mock-file-1',
      fileName: 'shared-document.pdf',
      fileSize: 1024 * 512, // 512 KB
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(), // 7天后
      maxDownloads: 10,
      remainingDownloads: 7,
      createdAt: new Date(Date.now() - 86400000).toISOString(), // 1天前
      isEncrypted: false,
      encryptedSessionKey: 'mock-encrypted-key',
      iv: 'mock-iv',
      fileHash: 'a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6q7r8s9t0u1v2w3x4y5z6',
      uploadTime: new Date(Date.now() - 172800000).toISOString(), // 2天前
    },
  };
}

/**
 * 模拟通过分享链接下载文件（用于测试）
 * @param {string} shareId - 分享ID
 * @param {string} password - 访问密码（可选）
 * @param {Object} options - 下载选项
 * @returns {Promise<{success: boolean, message: string, data?: {file: Blob, metadata: Object}}>} 下载结果
 */
export async function mockDownloadSharedFile(shareId, password = null, options = {}) {
  const { onProgress = null } = options;

  // 模拟文件数据
  const fileSize = 1024 * 512; // 512 KB
  const encryptedData = new Uint8Array(fileSize);
  crypto.getRandomValues(encryptedData);

  // 模拟下载进度
  return new Promise((resolve) => {
    let loaded = 0;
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
          shareId: shareId,
          fileId: 'mock-file-1',
          fileName: 'shared-document.pdf',
          fileSize: fileSize,
          encryptedSessionKey: 'mock-encrypted-key',
          iv: 'mock-iv',
          fileHash: 'a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6q7r8s9t0u1v2w3x4y5z6',
          uploadTime: new Date().toISOString(),
        };

        resolve({
          success: true,
          message: '下载成功！（模拟）',
          data: {
            file: blob,
            metadata: metadata,
          },
        });
      }
    }, 50); // 每 50ms 更新一次
  });
}

/**
 * 分享文件给好友
 * @param {Object} shareData - 分享数据
 * @param {string} shareData.fileId - 文件ID
 * @param {string} shareData.recipientId - 接收者用户ID
 * @param {string} shareData.encryptedSessionKey - 用接收者公钥加密的会话密钥
 * @param {string} shareData.iv - 初始化向量
 * @param {string} shareData.signature - 发送者的签名
 * @param {string} shareData.sharedAt - 分享时间
 * @returns {Promise<{success: boolean, message: string, data?: Object}>} 分享结果
 */
export async function shareFile(shareData) {
  try {
    const url = `${API_BASE_URL}/shares`;
    console.log('🔗 分享请求URL:', url);
    console.log('📦 分享数据:', shareData);
    
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${localStorage.getItem('authToken') || ''}`,
      },
      body: JSON.stringify(shareData),
    });

    console.log('📡 响应状态:', response.status, response.statusText);
    
    if (!response.ok) {
      const errorText = await response.text();
      console.error('❌ 错误响应:', errorText);
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const data = await response.json();
    return {
      success: true,
      message: '文件分享成功',
      data: data,
    };
  } catch (error) {
    console.error('分享文件失败:', error);
    return {
      success: false,
      message: error.message || '分享文件失败',
      data: null,
    };
  }
}

/**
 * 获取用户收到的分享文件列表
 * @param {string} userId - 用户ID
 * @returns {Promise<{success: boolean, message: string, data: Array}>}
 */
export async function getSharedFiles(userId) {
  try {
    const response = await fetch(`${API_BASE_URL}/shares/received/${userId}`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${localStorage.getItem('authToken') || ''}`,
      },
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const result = await response.json();
    return {
      success: true,
      message: '获取分享文件成功',
      data: result.data || [],
    };
  } catch (error) {
    console.error('获取分享文件失败:', error);
    return {
      success: false,
      message: error.message || '获取分享文件失败',
      data: [],
    };
  }
}







