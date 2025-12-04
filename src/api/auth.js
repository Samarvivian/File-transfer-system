/**
 * 用户认证 API 服务
 * 支持用户注册、登录、公钥上传等功能
 */

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api';

/**
 * 注册新用户
 * @param {Object} userData - 用户数据
 * @param {string} userData.username - 用户名
 * @param {string} userData.email - 邮箱
 * @param {string} userData.password - 密码
 * @param {string} userData.publicKey - Dilithium 公钥（Base64 字符串）
 * @returns {Promise<{success: boolean, message: string, data?: any}>} 注册结果
 */
export async function registerUser(userData) {
  try {
    const url = `${API_BASE_URL}/auth/register`;
    console.log('注册请求 URL:', url);
    console.log('API_BASE_URL:', API_BASE_URL);
    
    // 添加超时处理（30秒超时）
    const controller = new AbortController();
    const timeoutId = setTimeout(() => {
      controller.abort();
    }, 30000); // 30秒超时
    
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        username: userData.username,
        email: userData.email,
        password: userData.password,
        publicKey: userData.publicKey,
        algorithm: 'Dilithium-3',
      }),
      signal: controller.signal,
    });
    
    // 清除超时定时器
    clearTimeout(timeoutId);

    console.log('注册响应状态:', response.status, response.statusText);

    if (!response.ok) {
      let errorMessage = `HTTP ${response.status}: ${response.statusText}`;
      
      // 尝试解析错误响应
      try {
        const errorData = await response.json();
        errorMessage = errorData.message || errorData.error || errorMessage;
        
        // 如果是 404 错误，提供更详细的提示
        if (response.status === 404) {
          errorMessage = `API 端点未找到 (404)。请检查：
1. 后端服务器是否正在运行？
2. API 地址是否正确？当前地址: ${API_BASE_URL}
3. 后端路由是否正确配置？期望路径: ${url}`;
        }
      } catch (parseError) {
        // 如果无法解析 JSON，使用默认错误信息
        if (response.status === 404) {
          errorMessage = `API 端点未找到 (404)。请检查后端服务器是否正在运行，API 地址: ${API_BASE_URL}`;
        } else if (response.status === 0 || response.type === 'opaque') {
          errorMessage = `网络连接失败。可能是 CORS 问题或服务器未运行。请检查后端服务器是否正在运行，API 地址: ${API_BASE_URL}`;
        }
      }
      
      throw new Error(errorMessage);
    }

    const data = await response.json();
    
    return {
      success: true,
      message: '注册成功！',
      data: {
        userId: data.userId || data.id,
        username: data.username,
        email: data.email,
        publicKeyId: data.publicKeyId,
        createdAt: data.createdAt || new Date().toISOString(),
      },
    };
  } catch (error) {
    console.error('注册失败:', error);
    
    // 处理超时错误
    if (error.name === 'AbortError') {
      return {
        success: false,
        message: `请求超时（30秒）。请检查：
1. 后端服务器是否正在运行？
2. API 地址是否正确？当前地址: ${API_BASE_URL}
3. 网络连接是否正常？`,
      };
    }
    
    // 处理网络错误
    if (error.name === 'TypeError' && (error.message.includes('fetch') || error.message.includes('network'))) {
      return {
        success: false,
        message: `无法连接到后端服务器。请检查：
1. 后端服务器是否正在运行？（启动命令：在 server 目录下运行 node index.js）
2. API 地址是否正确？当前地址: ${API_BASE_URL}
3. 网络连接是否正常？`,
      };
    }
    
    return {
      success: false,
      message: error.message || '注册失败，请重试',
    };
  }
}

/**
 * 上传用户公钥
 * @param {string} userId - 用户ID
 * @param {string} publicKey - Dilithium 公钥（Base64 字符串）
 * @param {string} algorithm - 算法名称（默认为 'Dilithium-3'）
 * @returns {Promise<{success: boolean, message: string, data?: any}>} 上传结果
 */
export async function uploadPublicKey(userId, publicKey, algorithm = 'Dilithium-3') {
  try {
    const response = await fetch(`${API_BASE_URL}/users/${userId}/public-key`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${localStorage.getItem('authToken') || ''}`,
      },
      body: JSON.stringify({
        publicKey: publicKey,
        algorithm: algorithm,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ message: response.statusText }));
      throw new Error(errorData.message || `HTTP ${response.status}: ${response.statusText}`);
    }

    const data = await response.json();
    
    return {
      success: true,
      message: '公钥上传成功！',
      data: {
        publicKeyId: data.publicKeyId || data.id,
        algorithm: data.algorithm || algorithm,
        uploadedAt: data.uploadedAt || new Date().toISOString(),
      },
    };
  } catch (error) {
    console.error('上传公钥失败:', error);
    return {
      success: false,
      message: error.message || '上传公钥失败，请重试',
    };
  }
}

/**
 * 用户登录
 * @param {Object} credentials - 登录凭据
 * @param {string} credentials.email - 邮箱
 * @param {string} credentials.password - 密码
 * @returns {Promise<{success: boolean, message: string, data?: any}>} 登录结果
 */
export async function loginUser(credentials) {
  try {
    const response = await fetch(`${API_BASE_URL}/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: credentials.email,
        password: credentials.password,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ message: response.statusText }));
      throw new Error(errorData.message || `HTTP ${response.status}: ${response.statusText}`);
    }

    const data = await response.json();
    
    // 保存认证令牌
    if (data.token || data.accessToken) {
      localStorage.setItem('authToken', data.token || data.accessToken);
    }
    // 读取完整用户信息（包含头像等）
    let profile = null;
    try {
      const profileResp = await fetch(`${API_BASE_URL}/users/${data.userId || data.id}`, {
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('authToken') || ''}`,
        },
      });
      if (profileResp.ok) {
        const profileJson = await profileResp.json();
        profile = profileJson.data || null;
      }
    } catch (e) {
      // 忽略 profile 获取错误，继续返回登录结果
      console.warn('获取用户资料失败:', e);
    }

    return {
      success: true,
      message: '登录成功！',
      data: {
        userId: data.userId || data.id,
        username: data.username,
        email: data.email,
        token: data.token || data.accessToken,
        profile: profile, // may include avatar, publicKeyId, etc.
      },
    };
  } catch (error) {
    console.error('登录失败:', error);
    return {
      success: false,
      message: error.message || '登录失败，请检查您的凭据',
    };
  }
}

/**
 * 更新用户信息
 * @param {string} userId - 用户ID
 * @param {Object} userData - 要更新的用户数据
 * @param {string} [userData.username] - 新用户名
 * @param {string} [userData.email] - 新邮箱
 * @param {string} [userData.password] - 新密码
 * @param {string} [userData.avatar] - 头像（Base64字符串）
 * @returns {Promise<{success: boolean, message: string, data?: any}>} 更新结果
 */
export async function updateUser(userId, userData) {
  try {
    const response = await fetch(`${API_BASE_URL}/users/${userId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${localStorage.getItem('authToken') || ''}`,
      },
      body: JSON.stringify(userData),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ message: response.statusText }));
      throw new Error(errorData.message || `HTTP ${response.status}: ${response.statusText}`);
    }

    const data = await response.json();
    
    return {
      success: true,
      message: data.message || '用户信息更新成功',
      data: data.data || {
        userId: data.userId,
        username: data.username,
        email: data.email,
        avatar: data.avatar,
        updatedAt: data.updatedAt,
      },
    };
  } catch (error) {
    console.error('更新用户信息失败:', error);
    return {
      success: false,
      message: error.message || '更新用户信息失败，请重试',
    };
  }
}

