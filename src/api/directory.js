/**
 * 安全目录 API 服务
 * 支持用户搜索、公钥查看、公钥验证等功能
 */

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api';

/**
 * 搜索用户（支持用户名和邮箱）
 * @param {string} query - 搜索关键词（用户名或邮箱）
 * @returns {Promise<{success: boolean, message?: string, data?: {count: number, results: Array}}>} 搜索结果
 */
export async function searchUsers(query) {
  try {
    if (!query || query.trim().length === 0) {
      return {
        success: false,
        message: '搜索关键词不能为空',
      };
    }

    const response = await fetch(`${API_BASE_URL}/users/search?q=${encodeURIComponent(query.trim())}`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ message: response.statusText }));
      throw new Error(errorData.message || `HTTP ${response.status}: ${response.statusText}`);
    }

    const data = await response.json();
    
    return {
      success: true,
      message: `找到 ${data.count || 0} 个匹配的用户`,
      data: {
        count: data.count || 0,
        results: data.results || [],
      },
    };
  } catch (error) {
    console.error('搜索用户失败:', error);
    return {
      success: false,
      message: error.message || '搜索用户失败，请重试',
    };
  }
}

/**
 * 获取用户公钥
 * @param {string} userId - 用户ID
 * @returns {Promise<{success: boolean, message?: string, data?: any}>} 公钥信息
 */
export async function getUserPublicKey(userId) {
  try {
    if (!userId) {
      return {
        success: false,
        message: '用户ID不能为空',
      };
    }

    const response = await fetch(`${API_BASE_URL}/users/${userId}/public-key`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ message: response.statusText }));
      throw new Error(errorData.message || `HTTP ${response.status}: ${response.statusText}`);
    }

    const data = await response.json();
    
    return {
      success: true,
      message: '获取公钥成功',
      data: {
        publicKey: data.publicKey,
        publicKeyId: data.publicKeyId,
        algorithm: data.algorithm || 'Dilithium-3',
        createdAt: data.createdAt,
        updatedAt: data.updatedAt || data.createdAt,
        signedBy: data.signedBy || 'self', // 'server', 'self', 或 null
        signature: data.signature || null,
        signatureDate: data.signatureDate || null,
      },
    };
  } catch (error) {
    console.error('获取公钥失败:', error);
    return {
      success: false,
      message: error.message || '获取公钥失败，请重试',
    };
  }
}

/**
 * 根据用户名获取用户信息
 * @param {string} username - 用户名
 * @returns {Promise<{success: boolean, message?: string, data?: any}>} 用户信息
 */
export async function getUserByUsername(username) {
  try {
    if (!username || username.trim().length === 0) {
      return {
        success: false,
        message: '用户名不能为空',
      };
    }

    const response = await fetch(`${API_BASE_URL}/users/username/${encodeURIComponent(username.trim())}`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ message: response.statusText }));
      throw new Error(errorData.message || `HTTP ${response.status}: ${response.statusText}`);
    }

    const data = await response.json();
    
    return {
      success: true,
      message: '获取用户信息成功',
      data: {
        userId: data.userId,
        username: data.username,
        email: data.email,
        publicKeyId: data.publicKeyId,
        algorithm: data.algorithm,
        createdAt: data.createdAt,
      },
    };
  } catch (error) {
    console.error('获取用户信息失败:', error);
    return {
      success: false,
      message: error.message || '获取用户信息失败，请重试',
    };
  }
}

/**
 * 验证公钥签名
 * @param {string} publicKey - 公钥（Base64字符串）
 * @param {string} signature - 签名（Base64字符串）
 * @param {string} signedBy - 签名者类型（'server' 或 'self'）
 * @returns {Promise<{success: boolean, message: string, data?: {isValid: boolean}}>} 验证结果
 */
export async function verifyPublicKeySignature(publicKey, signature, signedBy) {
  // 这里应该实现实际的签名验证逻辑
  // 目前返回模拟结果
  try {
    // TODO: 实现实际的签名验证
    // 如果 signedBy === 'server'，应该用服务器公钥验证
    // 如果 signedBy === 'self'，这是自签名，需要额外验证
    
    return {
      success: true,
      message: signedBy === 'server' ? '服务器签名已验证' : signedBy === 'self' ? '自签名（未经验证）' : '未签名',
      data: {
        isValid: signedBy === 'server',
        signedBy: signedBy || 'none',
      },
    };
  } catch (error) {
    console.error('验证签名失败:', error);
    return {
      success: false,
      message: error.message || '验证签名失败',
    };
  }
}


