/**
 * 文件上传 API 服务
 */

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api';

/**
 * 上传加密文件
 * @param {Object} uploadData - 上传数据
 * @param {Blob} uploadData.encryptedFile - 加密后的文件（Blob）
 * @param {string} uploadData.encryptedSessionKey - 加密的会话密钥（Base64）
 * @param {string} uploadData.iv - 初始化向量（Base64）
 * @param {string} uploadData.fileName - 原始文件名
 * @param {number} uploadData.fileSize - 原始文件大小
 * @param {Function} onProgress - 上传进度回调函数 (progress: number) => void
 * @returns {Promise<{success: boolean, message: string, data?: any}>} 上传结果
 */
export async function uploadEncryptedFile(uploadData, onProgress = null) {
  try {
    const formData = new FormData();
    
    // 添加加密文件，字段名为 'file' 以匹配后端 multer 期望
    formData.append('file', uploadData.encryptedFile, 'encrypted_' + uploadData.fileName);
    
    // 添加加密元数据（与后端期望的字段名匹配）
    formData.append('encryptedSessionKey', uploadData.encryptedSessionKey);
    formData.append('iv', uploadData.iv);
    formData.append('uploaderId', uploadData.uploaderId || '');
    formData.append('fileHash', uploadData.fileHash || '');
    
    // 如果有分享信息，添加分享数据
    if (uploadData.sharedWith && uploadData.sharedWith.length > 0) {
      formData.append('sharedWith', JSON.stringify(uploadData.sharedWith));
    }
    
    // 如果有签名，添加签名元数据
    if (uploadData.signature) {
      formData.append('signature', uploadData.signature);
    }
    if (uploadData.signatureAlgorithm) {
      formData.append('signatureAlgorithm', uploadData.signatureAlgorithm);
    }
    if (uploadData.signaturePublicKeyId) {
      formData.append('signaturePublicKeyId', uploadData.signaturePublicKeyId);
    }
    if (uploadData.signatureTimestamp) {
      formData.append('signatureTimestamp', uploadData.signatureTimestamp);
    }

    // 使用 XMLHttpRequest 支持进度跟踪
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();

      // 监听上传进度
      if (onProgress) {
        xhr.upload.addEventListener('progress', (e) => {
          if (e.lengthComputable) {
            const percentComplete = (e.loaded / e.total) * 100;
            onProgress(percentComplete);
          }
        });
      }

      // 监听完成事件
      xhr.addEventListener('load', () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            const response = JSON.parse(xhr.responseText);
            resolve({
              success: true,
              message: '文件上传成功！',
              data: response.data || response,
            });
          } catch (error) {
            resolve({
              success: true,
              message: '文件上传成功！',
              data: { fileId: xhr.responseText },
            });
          }
        } else {
          reject({
            success: false,
            message: `上传失败：${xhr.status} ${xhr.statusText}`,
          });
        }
      });

      // 监听错误事件
      xhr.addEventListener('error', () => {
        reject({
          success: false,
          message: '网络错误，上传失败',
        });
      });

      // 监听中止事件
      xhr.addEventListener('abort', () => {
        reject({
          success: false,
          message: '上传已取消',
        });
      });

      // 发送请求到正确的后端端点
      xhr.open('POST', `${API_BASE_URL}/files/upload`);
      
      // 设置请求头（FormData 会自动设置 Content-Type，不要手动设置）
      // 如果需要认证，可以在这里添加 Authorization 头
      const token = localStorage.getItem('authToken');
      if (token) {
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      }

      xhr.send(formData);
    });
  } catch (error) {
    console.error('上传文件失败:', error);
    return {
      success: false,
      message: error.message || '上传失败，请重试',
    };
  }
}

/**
 * 模拟上传（用于测试，不实际发送到服务器）
 * @param {Object} uploadData - 上传数据
 * @param {Function} onProgress - 上传进度回调
 * @returns {Promise<{success: boolean, message: string, data?: any}>} 上传结果
 */
export async function mockUploadEncryptedFile(uploadData, onProgress = null) {
  return new Promise((resolve) => {
    // 模拟上传进度
    let progress = 0;
    const interval = setInterval(() => {
      progress += Math.random() * 30;
      if (progress > 100) {
        progress = 100;
        clearInterval(interval);
        resolve({
          success: true,
          message: '文件上传成功！（模拟）',
          data: {
            fileId: 'mock-file-' + Date.now(),
            fileName: uploadData.fileName,
            fileSize: uploadData.fileSize,
            uploadTime: new Date().toISOString(),
          },
        });
      } else if (onProgress) {
        onProgress(progress);
      }
    }, 100);
  });
}







