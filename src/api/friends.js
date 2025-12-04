const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api';

export async function getFriends(userId) {
  const res = await fetch(`${API_BASE_URL}/users/${userId}/friends`);
  return res.json();
}

export async function getIncomingRequests(userId) {
  const res = await fetch(`${API_BASE_URL}/friends/requests?userId=${userId}`);
  return res.json();
}

export async function sendFriendRequest(fromUserId, toEmail) {
  const res = await fetch(`${API_BASE_URL}/friends/request`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fromUserId, toEmail }),
  });
  return res.json();
}

export async function acceptFriendRequest(requestId) {
  const res = await fetch(`${API_BASE_URL}/friends/${requestId}/accept`, {
    method: 'POST',
  });
  return res.json();
}

export async function rejectFriendRequest(requestId) {
  const res = await fetch(`${API_BASE_URL}/friends/${requestId}/reject`, {
    method: 'POST',
  });
  return res.json();
}

/**
 * 删除好友
 * @param {string} userId - 当前用户ID
 * @param {string} friendId - 要删除的好友ID
 * @returns {Promise<{success: boolean, message?: string}>}
 */
export async function deleteFriend(userId, friendId) {
  try {
    const res = await fetch(`${API_BASE_URL}/users/${userId}/friends/${friendId}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
    });
    return res.json();
  } catch (error) {
    console.error('删除好友失败:', error);
    return {
      success: false,
      message: error.message || '删除好友失败',
    };
  }
}

/**
 * 验证邮箱是否已注册（通过搜索用户）
 * @param {string} email - 邮箱
 * @returns {Promise<{success: boolean, exists?: boolean, user?: any, message?: string}>}
 */
export async function validateUserEmail(email) {
  try {
    const res = await fetch(`${API_BASE_URL}/users/search?q=${encodeURIComponent(email.trim())}`, {
      method: "GET",
      headers: { "Content-Type": "application/json" },
    });
    const data = await res.json();

    // 检查是否找到了该邮箱的用户
    if (data.results && data.results.length > 0) {
      const foundUser = data.results.find((u) => u.email === email.trim());
      if (foundUser) {
        return {
          success: true,
          message: "邮箱已注册",
        };
      }
    }

    return {
      success: false,
      message: "该邮箱未注册",
    };
  } catch (error) {
    console.error("检查邮箱失败:", error);
    return {
      success: false,
      message: error.message || "检查邮箱失败",
    };
  }
}
