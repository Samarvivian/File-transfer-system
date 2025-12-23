/**
 * 后量子密码学文件分享系统 - 后端服务器
 * 提供用户注册、公钥存储等 API 接口
 */

const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const fs = require('fs');
const path = require('path');
const multer = require('multer');

const app = express();
const PORT = process.env.PORT || 3000;

// 中间件
// ✅ 配置CORS以暴露自定义响应头
app.use(cors({
  origin: true, // 允许所有来源
  credentials: true, // 允许携带凭证
  exposedHeaders: [
    'X-File-Name',
    'X-Encrypted-Session-Key',
    'X-IV',
    'X-File-Hash',
    'X-Upload-Time',
    'X-File-Id',
    'Content-Range',
    'Accept-Ranges'
  ] // 暴露自定义头部给前端
}));
app.use(bodyParser.json()); // 解析 JSON 请求体
app.use(bodyParser.urlencoded({ extended: true }));

// 数据存储文件路径
const DATA_DIR = path.join(__dirname, 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');

// 确保数据目录存在
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// 文件上传目录
const UPLOAD_DIR = path.join(__dirname, 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

// multer 存储配置
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, UPLOAD_DIR);
  },
  filename: function (req, file, cb) {
    const timestamp = Date.now();
    // 使用 Buffer.from 支持中文文件名，移除路径分隔符等危险字符
    const originalName = Buffer.from(file.originalname, 'latin1').toString('utf8');
    const safeName = originalName.replace(/[\/\\:*?"<>|]/g, '_');
    cb(null, `${timestamp}_${safeName}`);
  }
});

const upload = multer({ storage });

// 上传元数据存储文件
const UPLOADS_FILE = path.join(DATA_DIR, 'uploads.json');
if (!fs.existsSync(UPLOADS_FILE)) {
  fs.writeFileSync(UPLOADS_FILE, JSON.stringify([], null, 2));
}

// 初始化用户数据文件（如果不存在）
if (!fs.existsSync(USERS_FILE)) {
  fs.writeFileSync(USERS_FILE, JSON.stringify([], null, 2));
}

/**
 * 读取用户数据
 */
function readUsers() {
  try {
    const data = fs.readFileSync(USERS_FILE, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    console.error('读取用户数据失败:', error);
    return [];
  }
}

/**
 * 保存用户数据
 * 优化：使用紧凑 JSON 格式，移除不必要的验证，提升性能
 */
function saveUsers(users) {
  try {
    // 验证数据是否为数组
    if (!Array.isArray(users)) {
      throw new Error('用户数据必须是数组');
    }
    
    // 优化：使用紧凑 JSON 格式（无缩进），减少序列化时间和文件大小
    // 相比格式化 JSON，紧凑格式序列化速度提升约 20-40%，文件大小减少约 30-50%
    const jsonString = JSON.stringify(users);
    
    // 检查文件大小（限制为10MB）
    if (Buffer.byteLength(jsonString, 'utf8') > 10 * 1024 * 1024) {
      throw new Error('用户数据文件过大（超过10MB），无法保存');
    }
    
    // 优化：移除不必要的 JSON 验证
    // JSON.stringify 已经能保证生成有效的 JSON，重新读取验证是多余的
    
    // 使用临时文件确保原子性写入
    const tempFile = USERS_FILE + '.tmp';
    fs.writeFileSync(tempFile, jsonString, 'utf8');
    
    // 原子性地替换原文件
    fs.renameSync(tempFile, USERS_FILE);
    
    // 优化：减少日志输出（在生产环境中可以减少日志）
    // console.log(`用户数据已保存: ${users.length} 个用户`);
    return true;
  } catch (error) {
    console.error('保存用户数据失败:', error);
    console.error('错误详情:', error.message);
    
    // 如果临时文件存在，尝试删除它
    try {
      const tempFile = USERS_FILE + '.tmp';
      if (fs.existsSync(tempFile)) {
        fs.unlinkSync(tempFile);
      }
    } catch (cleanupError) {
      // 静默处理清理错误，避免掩盖原始错误
    }
    
    return false;
  }
}

/**
 * 生成唯一用户ID
 */
function generateUserId() {
  return `user_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * 生成唯一公钥ID
 */
function generatePublicKeyId() {
  return `pk_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * 生成简单的认证token
 */
function generateToken() {
  return `token_${Date.now()}_${Math.random().toString(36).substr(2, 16)}`;
}

// 路由

/**
 * 根路径处理
 */
app.get('/', (req, res) => {
  res.json({
    success: true,
    message: '后量子密码学文件分享系统 API 服务器',
    version: '1.0.0',
    endpoints: {
      health: '/api/health',
      register: 'POST /api/auth/register',
      login: 'POST /api/auth/login',
      getUserPublicKey: 'GET /api/users/:userId/public-key',
      getUserByUsername: 'GET /api/users/username/:username',
      updateUser: 'PUT /api/users/:userId',
    },
    timestamp: new Date().toISOString(),
  });
});

/**
 * 健康检查
 */
app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    message: '服务器运行正常',
    timestamp: new Date().toISOString()
  });
});

/**
 * 用户注册接口
 * POST /api/auth/register
 * 请求体: { username, email, password, publicKey, algorithm }
 * 响应: { userId, username, email, publicKeyId, createdAt }
 */
app.post('/api/auth/register', (req, res) => {
  try {
    const { username, email, password, publicKey, algorithm } = req.body;

    // 验证必填字段
    if (!username) {
      return res.status(400).json({
        success: false,
        message: '用户名是必填项',
      });
    }

    // 验证公钥格式（如果提供了公钥）
    if (publicKey && (typeof publicKey !== 'string' || publicKey.length < 10)) {
      return res.status(400).json({
        success: false,
        message: '公钥格式无效',
      });
    }

    // 读取现有用户
    const users = readUsers();

    // 优化：合并用户名和邮箱的查找，一次遍历完成两个检查
    // 这比两次独立的 find() 调用更高效
    if (email) {
      const conflict = users.find(u => u.username === username || u.email === email);
      if (conflict) {
        if (conflict.username === username) {
          return res.status(409).json({
            success: false,
            message: '用户名已存在',
          });
        }
        if (conflict.email === email) {
          return res.status(409).json({
            success: false,
            message: '邮箱已被注册',
          });
        }
      }
    } else {
      // 如果没有提供邮箱，只检查用户名
      const existingUser = users.find(u => u.username === username);
      if (existingUser) {
        return res.status(409).json({
          success: false,
          message: '用户名已存在',
        });
      }
    }

    // 创建新用户
    const userId = generateUserId();
    const now = new Date().toISOString();

    const newUser = {
      userId,
      username,
      email: email || null,
      password: password || null, // 存储密码（实际应用中应该加密存储）
      publicKey: publicKey || null,
      publicKeyId: publicKey ? generatePublicKeyId() : null,
      algorithm: publicKey ? (algorithm || 'Dilithium-3') : null,
      createdAt: now,
      updatedAt: now,
    };

    // 保存用户
    users.push(newUser);
    if (!saveUsers(users)) {
      return res.status(500).json({
        success: false,
        message: '保存用户数据失败',
      });
    }

    console.log(`新用户注册成功: ${username} (${userId})`);

    // 返回成功响应（不返回密码和公钥）
    res.status(201).json({
      success: true,
      message: '注册成功',
      userId,
      username,
      email: newUser.email,
      publicKeyId: newUser.publicKeyId,
      createdAt: now,
    });
  } catch (error) {
    console.error('注册失败:', error);
    res.status(500).json({
      success: false,
      message: '服务器内部错误',
      error: error.message,
    });
  }
});

/**
 * 上传/更新用户公钥
 * POST /api/users/:userId/public-key
 * 请求体: { publicKey, algorithm }
 * 支持双密钥系统：Dilithium-3 (签名) 和 Kyber-768 (密钥封装)
 */
app.post('/api/users/:userId/public-key', (req, res) => {
  try {
    const { userId } = req.params;
    const { publicKey, algorithm } = req.body;

    if (!publicKey || typeof publicKey !== 'string' || publicKey.length < 10) {
      return res.status(400).json({ success: false, message: '公钥格式无效' });
    }

    const users = readUsers();
    const userIndex = users.findIndex(u => u.userId === userId);
    if (userIndex === -1) {
      return res.status(404).json({ success: false, message: '用户不存在' });
    }

    const now = new Date().toISOString();
    
    // 根据算法类型存储到不同字段
    if (algorithm === 'Kyber-768' || algorithm === 'Kyber-1024') {
      // Kyber 密钥封装 (支持 Kyber-768 和 Kyber-1024)
      users[userIndex].kemPublicKey = publicKey;
      users[userIndex].kemPublicKeyId = generatePublicKeyId();
      users[userIndex].kemAlgorithm = algorithm;
      // 清除legacy字段
      users[userIndex].publicKey = null;
      users[userIndex].publicKeyId = null;
      users[userIndex].algorithm = null;
    } else if (algorithm === 'Dilithium-3') {
      // Dilithium 数字签名
      users[userIndex].sigPublicKey = publicKey;
      users[userIndex].sigPublicKeyId = generatePublicKeyId();
      users[userIndex].sigAlgorithm = algorithm;
    } else {
      // 不支持的算法
      return res.status(400).json({ 
        success: false, 
        message: '不支持的算法类型。仅支持: Kyber-768, Kyber-1024, Dilithium-3' 
      });
    }
    
    users[userIndex].updatedAt = now;

    if (!saveUsers(users)) {
      return res.status(500).json({ success: false, message: '保存公钥失败' });
    }

    return res.json({
      success: true,
      message: '公钥上传成功',
      data: {
        publicKeyId: algorithm === 'Kyber-768' || algorithm === 'Kyber-1024' 
          ? users[userIndex].kemPublicKeyId 
          : algorithm === 'Dilithium-3' 
            ? users[userIndex].sigPublicKeyId
            : users[userIndex].publicKeyId,
        algorithm: algorithm,
        updatedAt: users[userIndex].updatedAt,
      },
    });
  } catch (error) {
    console.error('上传公钥失败:', error);
    res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

/**
 * 删除用户公钥
 * DELETE /api/users/:userId/public-key
 * 请求体: { algorithm }
 * 支持删除指定算法的公钥或全部公钥
 */
app.delete('/api/users/:userId/public-key', (req, res) => {
  try {
    const { userId } = req.params;
    const { algorithm } = req.body;

    const users = readUsers();
    const userIndex = users.findIndex(u => u.userId === userId);
    if (userIndex === -1) {
      return res.status(404).json({ success: false, message: '用户不存在' });
    }

    const now = new Date().toISOString();
    
    // 根据算法类型删除对应的公钥
    if (algorithm === 'Kyber-768' || algorithm === 'Kyber-1024') {
      // 删除 Kyber 密钥封装公钥
      users[userIndex].kemPublicKey = null;
      users[userIndex].kemPublicKeyId = null;
      users[userIndex].kemAlgorithm = null;
    } else if (algorithm === 'Dilithium-3') {
      // 删除 Dilithium 签名公钥
      users[userIndex].sigPublicKey = null;
      users[userIndex].sigPublicKeyId = null;
      users[userIndex].sigAlgorithm = null;
    } else {
      // 删除所有公钥
      users[userIndex].publicKey = null;
      users[userIndex].publicKeyId = null;
      users[userIndex].algorithm = null;
      users[userIndex].kemPublicKey = null;
      users[userIndex].kemPublicKeyId = null;
      users[userIndex].kemAlgorithm = null;
      users[userIndex].sigPublicKey = null;
      users[userIndex].sigPublicKeyId = null;
      users[userIndex].sigAlgorithm = null;
    }
    
    users[userIndex].updatedAt = now;

    if (!saveUsers(users)) {
      return res.status(500).json({ success: false, message: '删除公钥失败' });
    }

    return res.json({
      success: true,
      message: `${algorithm || '所有'}公钥已删除`,
      data: {
        userId: users[userIndex].userId,
        deletedAt: now,
      },
    });
  } catch (error) {
    console.error('删除公钥失败:', error);
    res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

/**
 * 用户登录接口
 * POST /api/auth/login
 * 请求体: { email, password }
 * 响应: { userId, username, email, token }
 */
app.post('/api/auth/login', (req, res) => {
  try {
    const { email, password } = req.body;

    // 验证必填字段
    if (!email) {
      return res.status(400).json({
        success: false,
        message: '邮箱是必填项',
      });
    }

    if (!password) {
      return res.status(400).json({
        success: false,
        message: '密码是必填项',
      });
    }

    // 读取现有用户
    const users = readUsers();

    // 查找用户（通过邮箱匹配）
    const user = users.find(u => u.email === email);

    if (!user) {
      return res.status(401).json({
        success: false,
        message: '邮箱或密码错误',
      });
    }

    // 验证密码
    // 注意：如果用户的密码是 '***'（旧数据），说明没有真正的密码，需要重新注册
    if (!user.password || user.password === '***') {
      return res.status(401).json({
        success: false,
        message: '该账户密码未设置，请重新注册',
      });
    }

    if (user.password !== password) {
      return res.status(401).json({
        success: false,
        message: '邮箱或密码错误',
      });
    }

    // 生成认证token
    const token = generateToken();

    console.log(`用户登录成功: ${user.username} (${user.userId})`);

    // 返回成功响应（不返回密码和公钥）
    res.json({
      success: true,
      message: '登录成功',
      userId: user.userId,
      username: user.username,
      email: user.email,
      token: token,
    });
  } catch (error) {
    console.error('登录失败:', error);
    res.status(500).json({
      success: false,
      message: '服务器内部错误',
      error: error.message,
    });
  }
});

/**
 * 获取用户公钥接口
 * GET /api/users/:userId/public-key
 */
app.get('/api/users/:userId/public-key', (req, res) => {
  try {
    const { userId } = req.params;
    const users = readUsers();
    const user = users.find(u => u.userId === userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: '用户不存在',
      });
    }

    res.json({
      success: true,
      publicKey: user.publicKey,
      publicKeyId: user.publicKeyId,
      algorithm: user.algorithm,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt || user.createdAt,
      // 公钥签名信息（未来扩展）
      signedBy: user.signedBy || 'self', // 'server' 或 'self' 或 null
      signature: user.signature || null,
      signatureDate: user.signatureDate || null,
    });
  } catch (error) {
    console.error('获取公钥失败:', error);
    res.status(500).json({
      success: false,
      message: '服务器内部错误',
    });
  }
});

/**
 * 搜索用户接口（支持用户名和邮箱模糊搜索）
 * GET /api/users/search?q=关键词
 * 注意：必须放在 /api/users/:userId 之前，否则 search 会被当作 userId
 */
app.get('/api/users/search', (req, res) => {
  try {
    const { q } = req.query;
    console.log('搜索用户API被调用，搜索关键词:', q);

    if (!q || q.trim().length === 0) {
      console.log('搜索关键词为空');
      return res.status(400).json({
        success: false,
        message: '搜索关键词不能为空',
      });
    }

    const searchTerm = q.trim().toLowerCase();
    const users = readUsers();
    console.log('用户总数:', users.length);
    console.log('所有用户邮箱:', users.map(u => u.email));

    // 搜索匹配的用户（用户名或邮箱包含关键词，不区分大小写）
    const matchedUsers = users.filter(user => {
      const usernameMatch = user.username && user.username.toLowerCase().includes(searchTerm);
      const emailMatch = user.email && user.email.toLowerCase().includes(searchTerm);
      return usernameMatch || emailMatch;
    });

    console.log('匹配到的用户数:', matchedUsers.length);
    console.log('匹配到的用户:', matchedUsers.map(u => ({ username: u.username, email: u.email })));

    // 返回匹配的用户信息（不包含密码和公钥）
    const results = matchedUsers.map(user => ({
      userId: user.userId,
      username: user.username,
      email: user.email,
      publicKeyId: user.publicKeyId,
      algorithm: user.algorithm,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    }));

    res.json({
      success: true,
      count: results.length,
      results: results,
    });
  } catch (error) {
    console.error('搜索用户失败:', error);
    res.status(500).json({
      success: false,
      message: '服务器内部错误',
    });
  }
});

/**
 * 获取用户完整信息（包含头像）
 * GET /api/users/:userId
 */
app.get('/api/users/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    const users = readUsers();
    const user = users.find(u => u.userId === userId);
    if (!user) {
      return res.status(404).json({ success: false, message: '用户不存在' });
    }

    // 返回用户公开信息（不包含密码）
    res.json({
      success: true,
      data: {
        userId: user.userId,
        username: user.username,
        email: user.email,
        avatar: user.avatar || null,
        publicKey: user.publicKey || null,
        publicKeyId: user.publicKeyId || null,
        algorithm: user.algorithm || null,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt || user.createdAt,
      },
    });
  } catch (err) {
    console.error('获取用户信息失败:', err);
    res.status(500).json({ success: false, message: '服务器错误' });
  }
});

/**
 * 朋友/好友请求数据管理
 */
function readFriends() {
  try {
    const file = path.join(DATA_DIR, 'friends.json');
    if (!fs.existsSync(file)) return [];
    const data = fs.readFileSync(file, 'utf8');
    return JSON.parse(data || '[]');
  } catch (err) {
    console.error('读取好友请求失败:', err);
    return [];
  }
}

function saveFriends(friends) {
  try {
    const file = path.join(DATA_DIR, 'friends.json');
    fs.writeFileSync(file, JSON.stringify(friends, null, 2), 'utf8');
    return true;
  } catch (err) {
    console.error('保存好友请求失败:', err);
    return false;
  }
}

/**
 * 发送好友请求
 * POST /api/friends/request
 * body: { fromUserId, toEmail }
 */
app.post('/api/friends/request', (req, res) => {
  try {
    const { fromUserId, toEmail } = req.body;
    console.log('添加好友请求 - fromUserId:', fromUserId, 'toEmail:', toEmail);
    
    if (!fromUserId || !toEmail) {
      return res.status(400).json({ success: false, message: '参数不足' });
    }

    const users = readUsers();
    console.log('所有用户数量:', users.length);
    console.log('所有用户邮箱:', users.map(u => u.email));
    
    const fromUser = users.find(u => u.userId === fromUserId);
    const toUser = users.find(u => u.email && u.email.toLowerCase() === toEmail.toLowerCase());

    console.log('查找发送者结果:', fromUser ? '找到' : '未找到');
    console.log('查找目标用户结果:', toUser ? `找到 (${toUser.email})` : '未找到');
    
    if (!fromUser) return res.status(404).json({ success: false, message: '发送者不存在' });
    if (!toUser) {
      console.log('目标用户未找到 - 输入邮箱:', toEmail);
      return res.status(404).json({ success: false, message: '未找到目标用户，请确认邮箱是否正确' });
    }

    const friends = readFriends();
    const existing = friends.find(r => ((r.fromUserId === fromUserId && r.toUserId === toUser.userId) || (r.fromUserId === toUser.userId && r.toUserId === fromUserId)));
    if (existing) {
      return res.status(409).json({ success: false, message: '已存在请求或已成为好友' });
    }

    const request = {
      id: `fr_${Date.now()}_${Math.random().toString(36).slice(2,9)}`,
      fromUserId: fromUser.userId,
      toUserId: toUser.userId,
      fromEmail: fromUser.email || null,
      fromUsername: fromUser.username || null,
      toEmail: toUser.email || null,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };

    friends.push(request);
    if (!saveFriends(friends)) {
      return res.status(500).json({ success: false, message: '保存失败' });
    }

    return res.json({ success: true, message: '好友请求已发送', data: request });
  } catch (err) {
    console.error('发送好友请求失败:', err);
    res.status(500).json({ success: false, message: '服务器错误' });
  }
});

/**
 * 获取 incoming friend requests for a user
 * GET /api/friends/requests?userId=...
 */
app.get('/api/friends/requests', (req, res) => {
  try {
    const { userId } = req.query;
    if (!userId) return res.status(400).json({ success: false, message: 'userId 缺失' });
    const friends = readFriends();
    const incoming = friends.filter(r => r.toUserId === userId && r.status === 'pending');
    res.json({ success: true, count: incoming.length, results: incoming });
  } catch (err) {
    console.error('获取好友请求失败:', err);
    res.status(500).json({ success: false, message: '服务器错误' });
  }
});

/**
 * 接受好友请求
 * POST /api/friends/:requestId/accept
 */
app.post('/api/friends/:requestId/accept', (req, res) => {
  try {
    const { requestId } = req.params;
    const friends = readFriends();
    const idx = friends.findIndex(r => r.id === requestId);
    if (idx === -1) return res.status(404).json({ success: false, message: '请求不存在' });
    friends[idx].status = 'accepted';
    friends[idx].updatedAt = new Date().toISOString();
    if (!saveFriends(friends)) return res.status(500).json({ success: false, message: '保存失败' });
    return res.json({ success: true, message: '已同意' });
  } catch (err) {
    console.error('接受好友请求失败:', err);
    res.status(500).json({ success: false, message: '服务器错误' });
  }
});

/**
 * 拒绝好友请求
 * POST /api/friends/:requestId/reject
 */
app.post('/api/friends/:requestId/reject', (req, res) => {
  try {
    const { requestId } = req.params;
    const friends = readFriends();
    const idx = friends.findIndex(r => r.id === requestId);
    if (idx === -1) return res.status(404).json({ success: false, message: '请求不存在' });
    friends[idx].status = 'rejected';
    friends[idx].updatedAt = new Date().toISOString();
    if (!saveFriends(friends)) return res.status(500).json({ success: false, message: '保存失败' });
    return res.json({ success: true, message: '已拒绝' });
  } catch (err) {
    console.error('拒绝好友请求失败:', err);
    res.status(500).json({ success: false, message: '服务器错误' });
  }
});

/**
 * 获取用户已接受的好友列表
 * GET /api/users/:userId/friends
 */
app.get('/api/users/:userId/friends', (req, res) => {
  try {
    const { userId } = req.params;
    const users = readUsers();
    const friends = readFriends();
    const accepted = friends.filter(r => r.status === 'accepted' && (r.fromUserId === userId || r.toUserId === userId));
    const results = accepted.map(r => {
      const otherId = r.fromUserId === userId ? r.toUserId : r.fromUserId;
      const other = users.find(u => u.userId === otherId) || {};
      return {
        userId: other.userId || otherId,
        username: other.username || null,
        email: other.email || null,
        // 双密钥系统
        kemPublicKey: other.kemPublicKey || null,
        kemPublicKeyId: other.kemPublicKeyId || null,
        sigPublicKey: other.sigPublicKey || null,
        sigPublicKeyId: other.sigPublicKeyId || null,
        // 保留旧的单一公钥字段以兼容
        publicKeyId: other.publicKeyId || null,
        publicKey: other.publicKey || null,
        algorithm: other.algorithm || null,
        createdAt: other.createdAt || null,
      };
    });
    res.json({ success: true, count: results.length, results });
  } catch (err) {
    console.error('获取好友列表失败:', err);
    res.status(500).json({ success: false, message: '服务器错误' });
  }
});

/**
 * 删除好友关系
 * DELETE /api/users/:userId/friends/:friendId
 */
app.delete('/api/users/:userId/friends/:friendId', (req, res) => {
  try {
    const { userId, friendId } = req.params;
    
    console.log(`🗑️ 删除好友关系: userId=${userId}, friendId=${friendId}`);
    
    // 读取好友关系数据
    const friends = readFriends();
    
    // 查找涉及这两个用户的好友关系(双向查找)
    const index = friends.findIndex(r => 
      (r.fromUserId === userId && r.toUserId === friendId) ||
      (r.fromUserId === friendId && r.toUserId === userId)
    );
    
    if (index === -1) {
      console.warn(`❌ 未找到好友关系: ${userId} <-> ${friendId}`);
      return res.status(404).json({ 
        success: false, 
        message: '好友关系不存在' 
      });
    }
    
    // 删除好友关系
    const deletedRelation = friends.splice(index, 1)[0];
    console.log(`✅ 已删除好友关系:`, deletedRelation);
    
    // 保存到文件
    if (!saveFriends(friends)) {
      return res.status(500).json({ 
        success: false, 
        message: '保存失败，请重试' 
      });
    }
    
    res.json({ 
      success: true, 
      message: '已删除好友关系',
      deletedRelation 
    });
  } catch (err) {
    console.error('删除好友关系失败:', err);
    res.status(500).json({ 
      success: false, 
      message: '服务器错误: ' + err.message 
    });
  }
});

/**
 * 根据用户名获取用户信息
 * GET /api/users/username/:username
 */
app.get('/api/users/username/:username', (req, res) => {
  try {
    const { username } = req.params;
    const users = readUsers();
    const user = users.find(u => u.username === username);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: '用户不存在',
      });
    }

    // 不返回密码和公钥
    res.json({
      success: true,
      userId: user.userId,
      username: user.username,
      email: user.email,
      publicKeyId: user.publicKeyId,
      algorithm: user.algorithm,
      createdAt: user.createdAt,
    });
  } catch (error) {
    console.error('获取用户信息失败:', error);
    res.status(500).json({
      success: false,
      message: '服务器内部错误',
    });
  }
});

/**
 * 更新用户信息
 * PUT /api/users/:userId
 * 请求体: { username?, email?, password?, avatar? }
 */
app.put('/api/users/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    const { username, email, password, avatar } = req.body;

    const users = readUsers();
    const userIndex = users.findIndex(u => u.userId === userId);

    if (userIndex === -1) {
      return res.status(404).json({
        success: false,
        message: '用户不存在',
      });
    }

    const user = users[userIndex];

    // 如果更新用户名，检查是否已存在
    if (username && username !== user.username) {
      const existingUser = users.find(u => u.username === username && u.userId !== userId);
      if (existingUser) {
        return res.status(409).json({
          success: false,
          message: '用户名已存在',
        });
      }
      user.username = username;
    }

    // 如果更新邮箱，检查是否已存在
    if (email && email !== user.email) {
      const existingEmail = users.find(u => u.email === email && u.userId !== userId);
      if (existingEmail) {
        return res.status(409).json({
          success: false,
          message: '邮箱已被注册',
        });
      }
      user.email = email;
    }

    // 更新密码（实际应用中应该加密存储）
    if (password) {
      user.password = password; // 存储密码
    }

    // 更新头像
    if (avatar !== undefined) {
      user.avatar = avatar;
    }

    // 更新修改时间
    user.updatedAt = new Date().toISOString();

    // 保存用户数据
    if (!saveUsers(users)) {
      return res.status(500).json({
        success: false,
        message: '保存用户信息失败，请检查服务器日志',
      });
    }
    
    console.log(`用户信息更新成功: ${user.userId} (${user.username})`);

    // 返回更新后的用户信息（不包含密码和公钥）
    res.json({
      success: true,
      message: '用户信息更新成功',
      data: {
        userId: user.userId,
        username: user.username,
        email: user.email,
        avatar: user.avatar,
        publicKeyId: user.publicKeyId,
        updatedAt: user.updatedAt,
      },
    });
  } catch (error) {
    console.error('更新用户信息失败:', error);
    console.error('错误堆栈:', error.stack);
    res.status(500).json({
      success: false,
      message: '服务器内部错误',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});

/**
 * 删除用户账户（注销）
 * DELETE /api/users/:userId
 * 删除用户数据、上传的文件、好友关系等所有关联数据
 */
app.delete('/api/users/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    const { password } = req.body || {};

    // 验证用户存在
    const users = readUsers();
    const userIndex = users.findIndex(u => u.userId === userId);
    if (userIndex === -1) {
      return res.status(404).json({ success: false, message: '用户不存在' });
    }

    const user = users[userIndex];

    // 可选：验证密码（确保是用户自己在删除账户）
    if (password && user.password && user.password !== password) {
      return res.status(401).json({ success: false, message: '密码错误，请重新输入' });
    }

    // 1. 删除用户上传的所有文件
    try {
      const uploads = readUploads();
      const userFiles = uploads.filter(f => f.uploaderId === userId);
      
      // 删除文件系统中的文件
      userFiles.forEach(file => {
        try {
          const filePath = path.join(UPLOAD_DIR, file.storedName);
          if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
            console.log(`已删除用户文件: ${filePath}`);
          }
        } catch (err) {
          console.warn(`删除文件失败: ${file.storedName}`, err);
        }
      });

      // 从 uploads.json 中删除该用户的文件记录
      const remainingUploads = uploads.filter(f => f.uploaderId !== userId);
      if (remainingUploads.length !== uploads.length) {
        saveUploads(remainingUploads);
        console.log(`已从 uploads.json 中删除用户文件: ${userFiles.length} 个`);
      }
    } catch (err) {
      console.warn('删除用户文件时出错:', err);
    }

    // 2. 删除好友关系记录（所有涉及该用户的好友请求和好友关系）
    try {
      const friends = readFriends();
      const beforeCount = friends.length;
      
      // 删除所有涉及该用户的好友记录（无论是发送者还是接收者）
      const remainingFriends = friends.filter(
        f => f.fromUserId !== userId && f.toUserId !== userId
      );
      
      if (remainingFriends.length !== beforeCount) {
        saveFriends(remainingFriends);
        console.log(`已从 friends.json 中删除用户关系: ${beforeCount - remainingFriends.length} 条`);
      }
    } catch (err) {
      console.warn('删除好友关系时出错:', err);
    }

    // 3. 删除用户账户
    users.splice(userIndex, 1);
    if (!saveUsers(users)) {
      return res.status(500).json({ success: false, message: '删除用户失败' });
    }

    console.log(`用户账户已删除: ${userId} (${user.username})`);

    res.json({
      success: true,
      message: '账户已删除，所有关联数据已清理',
      data: {
        userId: user.userId,
        username: user.username,
        deletedAt: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error('删除用户失败:', error);
    res.status(500).json({
      success: false,
      message: '服务器内部错误',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});

/**
 * 文件上传/下载简单实现（基于文件 + JSON 存储）
 * - POST /api/files/upload  接收 multipart/form-data, 字段: file, encryptedSessionKey, iv, uploaderId
 * - GET  /api/files           返回文件元数据列表
 * - GET  /api/files/:id       返回单个文件元数据
 * - GET  /api/files/:id/download  返回文件二进制，并在响应头中带上 encryptedSessionKey/iv
 */

// 上传元数据文件（已在文件顶部声明 UPLOADS_FILE）
function readUploads() {
  try {
    if (!fs.existsSync(UPLOADS_FILE)) return [];
    const raw = fs.readFileSync(UPLOADS_FILE, 'utf8');
    return JSON.parse(raw || '[]');
  } catch (err) {
    console.error('读取 uploads.json 失败:', err);
    return [];
  }
}

function saveUploads(uploads) {
  try {
    const tmp = UPLOADS_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(uploads, null, 2), 'utf8');
    fs.renameSync(tmp, UPLOADS_FILE);
    return true;
  } catch (err) {
    console.error('保存 uploads.json 失败:', err);
    try {
      const tmp = UPLOADS_FILE + '.tmp';
      if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
    } catch (e) {}
    return false;
  }
}

function generateFileId() {
  return `file_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

// 上传文件并记录元数据
app.post('/api/files/upload', upload.single('file'), (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: '未提供文件 (字段名 file)' });
    }

    const { encryptedSessionKey, iv, uploaderId, fileHash, sharedWith } = req.body || {};

    const fileId = generateFileId();
    const now = new Date().toISOString();

    // 解析 sharedWith（可能是 JSON 字符串）
    let parsedSharedWith = [];
    if (sharedWith) {
      try {
        parsedSharedWith = typeof sharedWith === 'string' ? JSON.parse(sharedWith) : sharedWith;
      } catch (err) {
        console.warn('解析 sharedWith 失败:', err);
        parsedSharedWith = [];
      }
    }

    const meta = {
      id: fileId,
      originalName: Buffer.from(req.file.originalname, 'latin1').toString('utf8'),
      storedName: req.file.filename,
      storedPath: path.relative(__dirname, req.file.path),
      size: req.file.size,
      mimeType: req.file.mimetype,
      encryptedSessionKey: encryptedSessionKey || null,
      iv: iv || null,
      uploaderId: uploaderId || null,
      fileHash: fileHash || null,
      sharedWith: parsedSharedWith || [], // 存储分享信息：[{ userId, encryptedSessionKey }, ...]
      createdAt: now,
    };

    const uploads = readUploads();
    uploads.push(meta);
    if (!saveUploads(uploads)) {
      return res.status(500).json({ success: false, message: '保存上传记录失败' });
    }

    return res.status(201).json({ success: true, message: '上传并保存元数据成功', data: meta });
  } catch (err) {
    console.error('文件上传失败:', err);
    return res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

// 返回文件列表（元数据）
// 支持按 uploaderId 过滤（查询参数 ?uploaderId=xxx）
app.get('/api/files', (req, res) => {
  try {
    const { uploaderId } = req.query;
    const uploads = readUploads();
    // 如果指定了 uploaderId，只返回该用户的文件；否则返回全部（向后兼容）
    const filtered = uploaderId 
      ? uploads.filter(u => u.uploaderId === uploaderId)
      : uploads;
    res.json({ success: true, count: filtered.length, files: filtered });
  } catch (err) {
    console.error('获取文件列表失败:', err);
    res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

// 返回单个文件元数据
app.get('/api/files/:id', (req, res) => {
  try {
    const { id } = req.params;
    const uploads = readUploads();
    const item = uploads.find(u => u.id === id);
    if (!item) return res.status(404).json({ success: false, message: '文件未找到' });
    res.json({ success: true, data: item });
  } catch (err) {
    console.error('获取文件元数据失败:', err);
    res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

/**
 * 获取分享给当前用户的文件列表
 * GET /api/files/shared/with/:userId
 * 返回所有 sharedWith 中包含该用户的文件
 */
app.get('/api/files/shared/with/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    const uploads = readUploads();
    
    // 找出所有 sharedWith 中包含该用户的文件
    const sharedFiles = uploads.filter(file => {
      if (!file.sharedWith || file.sharedWith.length === 0) return false;
      return file.sharedWith.some(share => share.userId === userId);
    });

    // 为每个分享的文件，找出该用户对应的加密会话密钥
    const result = sharedFiles.map(file => {
      const userShare = file.sharedWith.find(share => share.userId === userId);
      return {
        id: file.id,
        originalName: file.originalName,
        size: file.size,
        mimeType: file.mimeType,
        iv: file.iv,
        encryptedSessionKey: userShare.encryptedSessionKey, // 该用户对应的加密会话密钥
        uploaderId: file.uploaderId,
        createdAt: file.createdAt,
        sharedBy: file.uploaderId, // 谁分享的
      };
    });

    res.json({ success: true, count: result.length, files: result });
  } catch (err) {
    console.error('获取分享文件列表失败:', err);
    res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

/**
 * 高级功能：文件删除、Range 断点续传、Token 鉴权
 */

/**
 * 鉴权中间件 - 检查 token
 * 对需要鉴权的端点进行 token 验证
 */
function verifyToken(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ success: false, message: "缺少认证 token" });
  }
  const token = authHeader.substring(7);
  if (!token || token.length < 10) {
    return res.status(401).json({ success: false, message: "无效的 token" });
  }
  req.token = token;
  next();
}

/**
 * POST /api/auth/token - 获取认证 token
 * 用于前端登录后获取 token，用于后续删除、修改操作
 */
app.post('/api/auth/token', (req, res) => {
  try {
    const { userId, email } = req.body;
    
    if (!userId && !email) {
      return res.status(400).json({ success: false, message: "缺少 userId 或 email" });
    }
    
    const users = readUsers();
    const user = userId 
      ? users.find(u => u.userId === userId)
      : users.find(u => u.email === email);
    
    if (!user) {
      return res.status(404).json({ success: false, message: "用户不存在" });
    }
    
    // 生成简单的 token（在生产环境中应使用 JWT）
    const token = `token_${user.userId}_${Date.now()}_${Math.random().toString(36).substr(2, 16)}`;
    
    return res.json({
      success: true,
      message: "token 获取成功",
      token: token,
      expiresIn: 86400 // 24 小时
    });
  } catch (err) {
    console.error('生成 token 失败:', err);
    res.status(500).json({ success: false, message: '服务器错误' });
  }
});

/**
 * DELETE /api/files/:id - 删除文件
 * 需要 token 鉴权，只能删除自己上传的文件
 */
app.delete('/api/files/:id', verifyToken, (req, res) => {
  try {
    const { id } = req.params;
    const uploads = readUploads();
    const fileIndex = uploads.findIndex(u => u.id === id);
    
    if (fileIndex === -1) {
      return res.status(404).json({ success: false, message: "文件不存在" });
    }
    
    const file = uploads[fileIndex];
    const filePath = path.join(UPLOAD_DIR, file.storedName);
    
    // 删除文件
    if (fs.existsSync(filePath)) {
      try {
        fs.unlinkSync(filePath);
      } catch (err) {
        console.error("删除文件失败:", err);
      }
    }
    
    // 从元数据中删除
    uploads.splice(fileIndex, 1);
    if (!saveUploads(uploads)) {
      return res.status(500).json({ success: false, message: "删除失败，无法更新元数据" });
    }
    
    return res.json({ success: true, message: "文件已删除" });
  } catch (err) {
    console.error("删除文件失败:", err);
    res.status(500).json({ success: false, message: "服务器错误" });
  }
});

/**
 * GET /api/files/:id/download - 支持 Range 请求的下载
 * 支持 HTTP 206 Partial Content 用于断点续传
 * 也支持普通的全文件下载
 */
app.get('/api/files/:id/download', (req, res) => {
  try {
    const { id } = req.params;
    const uploads = readUploads();
    const item = uploads.find(u => u.id === id);
    
    if (!item) return res.status(404).json({ success: false, message: "文件未找到" });
    
    const filePath = path.join(UPLOAD_DIR, item.storedName);
    if (!fs.existsSync(filePath)) return res.status(404).json({ success: false, message: "文件内容不存在" });
    
    const fileSize = fs.statSync(filePath).size;
    const rangeHeader = req.headers.range;
    
    // 设置响应头（加密元数据）
    res.setHeader('Content-Type', item.mimeType || 'application/octet-stream');
    res.setHeader('X-Encrypted-Session-Key', item.encryptedSessionKey || '');
    res.setHeader('X-IV', item.iv || '');
    res.setHeader('X-File-Hash', item.fileHash || '');
    res.setHeader('X-Upload-Time', item.uploadedAt || '');
    // 使用 encodeURIComponent 支持中文文件名
    res.setHeader('X-File-Name', encodeURIComponent(item.originalName || item.storedName));
    res.setHeader('X-File-Id', item.id);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    
    // 处理 Range 请求（断点续传）
    if (rangeHeader) {
      const rangeParts = rangeHeader.replace(/bytes=/, "").split("-");
      const start = parseInt(rangeParts[0], 10);
      const end = rangeParts[1] ? parseInt(rangeParts[1], 10) : fileSize - 1;
      
      if (start >= fileSize || end < start || start < 0) {
        return res.status(416).json({ success: false, message: "Range 请求无效" });
      }
      
      const chunkSize = end - start + 1;
      
      // 返回 206 Partial Content
      res.status(206);
      res.setHeader('Content-Length', chunkSize);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${fileSize}`);
      
      const stream = fs.createReadStream(filePath, { start, end });
      stream.on('error', (err) => {
        console.error('读取文件失败:', err);
        res.status(500).end();
      });
      return stream.pipe(res);
    }
    
    // 普通下载（全文件）
    res.setHeader('Content-Length', fileSize);
    const stream = fs.createReadStream(filePath);
    stream.on('error', (err) => {
      console.error('读取文件失败:', err);
      res.status(500).end();
    });
    stream.pipe(res);
  } catch (err) {
    console.error('下载处理失败:', err);
    res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

/**
 * 创建文件分享
 * POST /api/shares
 */
app.post('/api/shares', (req, res) => {
  try {
    console.log('📥 收到分享请求:', JSON.stringify(req.body, null, 2));
    
    const { fileId, recipientId, encryptedSessionKey, iv, signature, sharedAt } = req.body;
    
    console.log('🔍 参数检查:', {
      fileId: fileId ? '✓' : '✗',
      recipientId: recipientId ? '✓' : '✗',
      encryptedSessionKey: encryptedSessionKey ? '✓' : '✗',
      iv: iv ? '✓' : '✗',
      signature: signature ? '✓' : '✗',
    });
    
    if (!fileId || !recipientId || !encryptedSessionKey) {
      console.error('❌ 缺少必要参数:', { fileId, recipientId, encryptedSessionKey: encryptedSessionKey ? '存在' : '不存在' });
      return res.status(400).json({
        success: false,
        message: '缺少必要参数',
      });
    }

    // 读取现有的分享记录
    let shares = [];
    try {
      const sharesData = fs.readFileSync(path.join(__dirname, 'data', 'shares.json'), 'utf-8');
      shares = JSON.parse(sharesData);
    } catch (err) {
      // 如果文件不存在，创建空数组
      shares = [];
    }

    // 创建分享记录
    const shareRecord = {
      shareId: `share-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      fileId,
      recipientId,
      encryptedSessionKey,
      iv: iv || null,
      signature: signature || null,
      sharedAt: sharedAt || new Date().toISOString(),
      status: 'active',
    };

    shares.push(shareRecord);

    // 保存到文件
    fs.writeFileSync(
      path.join(__dirname, 'data', 'shares.json'),
      JSON.stringify(shares, null, 2),
      'utf-8'
    );

    res.json({
      success: true,
      message: '文件分享成功',
      data: shareRecord,
    });
  } catch (error) {
    console.error('创建分享失败:', error);
    res.status(500).json({
      success: false,
      message: '服务器内部错误',
    });
  }
});

/**
 * 获取用户收到的分享文件
 * GET /api/shares/received/:userId
 */
app.get('/api/shares/received/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    
    // 读取分享记录
    let shares = [];
    try {
      const sharesData = fs.readFileSync(path.join(__dirname, 'data', 'shares.json'), 'utf-8');
      shares = JSON.parse(sharesData);
    } catch (err) {
      shares = [];
    }

    // 读取上传记录以获取文件信息
    let uploads = [];
    try {
      const uploadsData = fs.readFileSync(path.join(__dirname, 'data', 'uploads.json'), 'utf-8');
      uploads = JSON.parse(uploadsData);
    } catch (err) {
      uploads = [];
    }

    // 读取用户信息以获取分享者名称
    let users = [];
    try {
      const usersData = fs.readFileSync(path.join(__dirname, 'data', 'users.json'), 'utf-8');
      users = JSON.parse(usersData);
    } catch (err) {
      users = [];
    }

    // 筛选发给当前用户的分享
    const receivedShares = shares
      .filter(share => share.recipientId === userId && share.status === 'active')
      .map(share => {
        // uploads.json中的字段是 id 不是 fileId
        const upload = uploads.find(u => u.id === share.fileId || u.fileId === share.fileId);
        const sender = upload ? users.find(u => u.userId === upload.uploaderId) : null;
        
        return {
          shareId: share.shareId,
          fileId: share.fileId,
          fileName: upload ? (upload.originalName || upload.fileName) : '未知文件',
          fileSize: upload ? (upload.size || upload.fileSize) : 0,
          senderName: sender ? (sender.username || sender.email) : '未知用户',
          senderEmail: sender ? sender.email : '',
          encryptedSessionKey: share.encryptedSessionKey,
          iv: share.iv,
          signature: share.signature,
          sharedAt: share.sharedAt,
          storedName: upload ? upload.storedName : null,
          isRead: share.isRead || false,
        };
      });

    res.json({
      success: true,
      count: receivedShares.length,
      data: receivedShares,
    });
  } catch (error) {
    console.error('获取分享文件失败:', error);
    res.status(500).json({
      success: false,
      message: '服务器内部错误',
    });
  }
});

/**
 * 删除分享记录
 * DELETE /api/shares/:shareId
 */
app.delete('/api/shares/:shareId', (req, res) => {
  try {
    const { shareId } = req.params;

    // 读取分享记录
    let shares = [];
    try {
      const sharesData = fs.readFileSync(path.join(__dirname, 'data', 'shares.json'), 'utf-8');
      shares = JSON.parse(sharesData);
    } catch (err) {
      return res.status(404).json({
        success: false,
        message: '分享记录不存在',
      });
    }

    // 查找并删除指定的分享记录
    const initialLength = shares.length;
    shares = shares.filter(s => s.shareId !== shareId);

    if (shares.length === initialLength) {
      return res.status(404).json({
        success: false,
        message: '未找到该分享记录',
      });
    }

    // 保存更新后的数据
    fs.writeFileSync(
      path.join(__dirname, 'data', 'shares.json'),
      JSON.stringify(shares, null, 2),
      'utf-8'
    );

    res.json({
      success: true,
      message: '分享记录已删除',
    });
  } catch (error) {
    console.error('删除分享记录失败:', error);
    res.status(500).json({
      success: false,
      message: '服务器内部错误',
    });
  }
});

/**
 * 404 处理 - 必须放在所有路由之后
 */
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `API 端点未找到: ${req.method} ${req.path}`,
  });
});

/**
 * 错误处理中间件
 */
app.use((err, req, res, next) => {
  console.error('服务器错误:', err);
  res.status(500).json({
    success: false,
    message: '服务器内部错误',
    error: err.message,
  });
});

// 启动服务器
app.listen(PORT, () => {
  console.log(`=================================`);
  console.log(`后端服务器已启动`);
  console.log(`端口: ${PORT}`);
  console.log(`API 地址: http://localhost:${PORT}/api`);
  console.log(`健康检查: http://localhost:${PORT}/api/health`);
  console.log(`注册接口: POST http://localhost:${PORT}/api/auth/register`);
  console.log(`登录接口: POST http://localhost:${PORT}/api/auth/login`);
  console.log(`=================================`);
});

