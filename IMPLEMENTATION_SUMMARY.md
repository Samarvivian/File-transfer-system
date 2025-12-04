# 文件上传与下载功能 - 实施完成总结

## ✅ 已完成的工作

### 后端实现（server/index.js）

已实现以下 API 端点：

#### 1. POST /api/files/upload
- **功能**: 上传加密文件
- **请求**: multipart/form-data
  - `file` (必须) - 加密文件二进制
  - `encryptedSessionKey` - 加密的会话密钥（Base64）
  - `iv` - 初始化向量（Base64）
  - `uploaderId` - 上传者 ID
  - `fileHash` - 可选的文件哈希
- **响应**: 201 Created + 文件元数据 JSON
- **存储位置**:
  - 文件: `server/uploads/` (使用时间戳+原始文件名)
  - 元数据: `server/data/uploads.json` (JSON 数组)

#### 2. GET /api/files
- **功能**: 获取所有文件列表
- **响应**: 文件元数据数组（包含 id、originalName、size、uploaderId 等）
- **用途**: 前端用于展示可下载的文件列表

#### 3. GET /api/files/:id
- **功能**: 获取单个文件的元数据
- **响应**: 单个文件的完整元数据（包含加密密钥、IV 等）

#### 4. GET /api/files/:id/download
- **功能**: 下载文件二进制
- **响应**: 文件二进制内容 + 响应头
- **响应头**: 包含 X-Encrypted-Session-Key、X-IV、X-File-Name、X-File-Id 等
- **用途**: 前端可从响应头提取加密元数据用于解密

### 前端修改

#### 1. FileUploadView.vue
- ✅ 改 `useMockUpload` 为 `false`（使用真实 API）
- ✅ 上传时添加 `uploaderId` 字段
- ✅ 上传时添加 `fileHash` 字段

#### 2. FileDownloadView.vue  
- ✅ 改 `useMockDownload` 为 `false`（使用真实 API）
- ✅ 下载时会自动读取响应头中的 `X-Encrypted-Session-Key` 和 `X-IV`
- ✅ 前端会用私钥解密会话密钥，然后解密文件

#### 3. src/api/upload.js
- ✅ 修改上传端点从 `/api/upload` 改为 `/api/files/upload`
- ✅ 修改 FormData 字段名为 `file`（匹配后端 multer 期望）
- ✅ 添加 `encryptedSessionKey`、`iv`、`uploaderId` 字段

### 文档与测试脚本

- ✅ `END_TO_END_TEST.md` - 完整的测试指南（包含 curl 示例和手册步骤）
- ✅ `simple_test.js` - Node.js 测试脚本（验证后端可用性）
- ✅ `test.ps1` / `run_test.ps1` - PowerShell 测试脚本

---

## 🏗️ 系统架构

### 数据流向（上传）

```
用户 A (文件上传者)
│
├─ 选择文件
├─ 前端本地加密 (使用用户自己的公钥)
│  ├─ 生成随机会话密钥 (AES-256)
│  ├─ 文件用会话密钥加密 (AES-256-GCM)
│  ├─ 会话密钥用 Kyber-768 加密 (PQC 密钥交换)
│
└─ POST /api/files/upload (multipart/form-data)
   ├─ 字段 file: 加密文件二进制
   ├─ 字段 encryptedSessionKey: 加密的会话密钥 (Base64)
   ├─ 字段 iv: 初始化向量 (Base64)
   ├─ 字段 uploaderId: 用户 ID
   │
   └─ 后端接收并处理
      ├─ 保存文件到 server/uploads/
      ├─ 记录元数据到 server/data/uploads.json
      └─ 返回 201 + 文件 ID
```

### 数据流向（下载）

```
用户 B (文件下载者)
│
├─ GET /api/files (获取文件列表)
│  └─ 前端显示可下载的文件列表
│
├─ 选择文件并点击下载
│
├─ GET /api/files/:id/download
│  ├─ 响应头包含:
│  │  ├─ X-Encrypted-Session-Key
│  │  ├─ X-IV
│  │  ├─ X-File-Name
│  │  └─ X-File-Id
│  │
│  └─ 响应体: 加密文件二进制
│
└─ 前端本地解密
   ├─ 从响应头提取 encryptedSessionKey、iv
   ├─ 用用户自己的私钥解密会话密钥 (Kyber-768)
   ├─ 用会话密钥解密文件 (AES-256-GCM)
   │
   └─ 触发浏览器下载解密后的文件
```

---

## 🔧 如何运行测试

### 前提条件

1. **确保后端已安装依赖**:
   ```bash
   cd server
   npm install
   ```

2. **启动后端服务器**:
   ```bash
   cd server
   node index.js
   # 输出: 后端服务器已启动，端口: 3000
   ```

### 方案 A：使用 Node.js 脚本验证后端

```bash
cd e:\grade-3\class\ruangong\code\vue-material-kit-master
node simple_test.js
```

**预期输出**:
```
========================================
后端文件 API 端到端测试
========================================

[1] 创建测试文件...
OK - test_file.txt created

[2] 健康检查...
OK - Backend running

[3] 获取文件列表...
OK - Total files: N
```

### 方案 B：使用浏览器进行完整端到端测试

1. **启动后端**:
   ```bash
   cd server
   node index.js
   ```

2. **启动前端** (新终端):
   ```bash
   npm run dev
   # 访问 http://localhost:5173
   ```

3. **前端测试流程**:
   - 创建账户并登录
   - 进入"设置"页面生成密钥对
   - 进入"文件上传"页面上传文件
   - 进入"文件下载"页面查看列表
   - 点击下载按钮下载并自动解密

### 方案 C：使用 curl 命令行测试

```bash
# 1. 创建测试文件
echo "Test content" > test.txt

# 2. 上传文件
curl -X POST -F "file=@test.txt" \
  -F "encryptedSessionKey=DEMO_KEY" \
  -F "iv=DEMO_IV" \
  -F "uploaderId=user_001" \
  http://localhost:3000/api/files/upload

# 返回示例:
# {
#   "success": true,
#   "message": "上传并保存元数据成功",
#   "data": {
#     "id": "file_1701388800000_abc123",
#     "originalName": "test.txt",
#     "size": 12,
#     ...
#   }
# }

# 3. 获取文件列表
curl http://localhost:3000/api/files

# 4. 下载文件
curl http://localhost:3000/api/files/file_1701388800000_abc123/download \
  -o downloaded.txt
```

---

## 📁 文件存储结构

```
server/
├── data/
│   ├── users.json          # 用户数据
│   ├── uploads.json        # 文件元数据 (JSON 数组)
│   ├── friends.json        # 好友关系数据
│   └── uploads.json 示例:
│       [
│         {
│           "id": "file_1701388800000_abc123",
│           "originalName": "document.pdf",
│           "storedName": "1701388800000_document.pdf",
│           "size": 102400,
│           "mimeType": "application/pdf",
│           "encryptedSessionKey": "...",
│           "iv": "...",
│           "uploaderId": "user_001",
│           "fileHash": "...",
│           "createdAt": "2025-12-01T10:00:00Z"
│         }
│       ]
│
├── uploads/                # 保存的文件内容
│   ├── 1701388800000_document.pdf
│   ├── 1701388800001_image.png
│   └── ...
│
└── index.js               # 后端服务器主文件 (已添加 /api/files/* 端点)
```

---

## 🔐 加密流程说明

### 上传时的加密

1. **前端生成会话密钥** (Session Key)
   - 使用 crypto.getRandomValues() 生成 256 位随机数
   - 后续用于 AES-256-GCM 文件加密

2. **文件加密**
   - 算法: AES-256-GCM (AEAD 认证加密)
   - 密钥: 会话密钥
   - 输入: 原始文件内容
   - 输出: 加密后的文件二进制

3. **会话密钥加密**
   - 算法: Kyber-768 (后量子密钥交换)
   - 公钥: 用户自己的公钥
   - 输入: 会话密钥
   - 输出: encryptedSessionKey

4. **发送到服务器**
   - FormData 包含: 加密文件、encryptedSessionKey、iv、uploaderId
   - 服务器以原样保存（无需服务器有私钥）

### 下载时的解密

1. **前端获取文件和元数据**
   - GET /api/files/:id/download
   - 响应头包含: X-Encrypted-Session-Key、X-IV

2. **解密会话密钥**
   - 算法: Kyber-768（使用私钥）
   - 输入: X-Encrypted-Session-Key
   - 输出: 会话密钥

3. **解密文件**
   - 算法: AES-256-GCM
   - 密钥: 会话密钥
   - 输入: 加密文件 + X-IV
   - 输出: 原始文件内容

4. **触发下载**
   - 前端创建 Blob URL
   - 模拟 `<a>` 标签点击
   - 浏览器下载原始文件

---

## ⚙️ 配置说明

### 后端配置

**端口设置** (`server/index.js`):
```javascript
const PORT = process.env.PORT || 3000;
```

可通过环境变量修改:
```bash
$env:PORT=3001; node index.js  # 使用端口 3001
```

**上传文件大小限制** (当前无限制，可在 multer 配置中添加):
```javascript
const upload = multer({
  storage: storage,
  limits: { fileSize: 100 * 1024 * 1024 } // 100 MB
});
```

### 前端配置

**API 基础 URL** (`src/api/download.js` 和 `src/api/upload.js`):
```javascript
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api';
```

可通过 `.env` 文件配置:
```env
VITE_API_BASE_URL=http://your-server:3000/api
```

---

## 🐛 常见问题排查

### 问题 1: 后端无法启动 - EADDRINUSE
**错误**: `listen EADDRINUSE: address already in use :::3000`

**解决方案**:
```bash
# 查找占用进程
netstat -aon | Select-String ":3000"

# 杀死进程 (替换 PID)
taskkill /PID <PID> /F

# 或改用另一个端口
$env:PORT=3001; node index.js
```

### 问题 2: 前端无法连接后端
**错误**: 网络错误、POST /api/files/upload 404

**排查**:
```bash
# 检查后端是否运行
curl http://localhost:3000/api/health

# 检查 API 基础 URL 是否正确
# 在浏览器控制台: console.log(import.meta.env.VITE_API_BASE_URL)

# 确保 useMockUpload = false 和 useMockDownload = false
```

### 问题 3: 上传文件失败 - "未提供文件"
**原因**: FormData 字段名不匹配

**检查**:
```javascript
// 应该是: formData.append('file', ...)
// 不是:  formData.append('encryptedFile', ...)
```

### 问题 4: 下载后文件损坏
**原因**: 加密/解密密钥或 IV 不匹配

**排查**:
```bash
# 检查响应头中的加密元数据
curl -v http://localhost:3000/api/files/file_id/download

# 确保前端正确读取了响应头
# 在浏览器控制台检查: 
# - encryptedSessionKey 是否正确
# - iv 是否正确
```

---

## 📊 测试检查清单

在考虑功能完成前，请验证以下项目:

- [ ] 后端启动无错误 (listening on port 3000)
- [ ] GET /api/health 返回成功
- [ ] GET /api/files 返回 JSON 数组 (即使为空)
- [ ] 通过 curl/Postman 上传文件成功 (返回 201 + 文件ID)
- [ ] server/uploads 目录包含上传的文件
- [ ] server/data/uploads.json 包含元数据记录
- [ ] GET /api/files/:id 返回元数据
- [ ] GET /api/files/:id/download 返回二进制 + 响应头
- [ ] 前端 npm run dev 启动无错误
- [ ] 浏览器可访问 http://localhost:5173
- [ ] 可以登录或注册
- [ ] 设置页面可生成密钥
- [ ] 文件上传页面可上传文件
- [ ] 文件下载页面可看到上传的文件
- [ ] 点击下载按钮可下载文件
- [ ] 下载的文件内容正确

---

## 🚀 下一步迭代建议

### 短期（立即可做）

1. **集成测试**
   - 编写自动化测试脚本
   - 验证 API 正确性

2. **错误处理**
   - 更详细的错误消息
   - 客户端错误恢复

3. **进度显示**
   - 大文件上传进度条
   - 实时下载进度

### 中期（1-2 周）

1. **Range 请求支持** (断点续传)
   - 支持 HTTP 206 Partial Content
   - 适合大文件下载

2. **用户鉴权**
   - token 验证
   - 限制用户只能下载自己的文件

3. **文件管理**
   - 删除文件功能
   - 文件过期自动清理
   - 用户文件配额

4. **性能优化**
   - 文件压缩
   - 缓存优化
   - 数据库替代 JSON 存储

### 长期（1 个月+）

1. **社交功能**
   - 文件分享链接
   - 分享权限管理
   - 共同编辑

2. **高级加密**
   - 支持更多 PQC 算法
   - 后量子签名

3. **云存储集成**
   - 对接阿里云 OSS / AWS S3
   - 跨地域备份

---

## 📞 技术支持

遇到问题？按以下步骤进行排查:

1. **检查日志**
   - 后端控制台输出
   - 浏览器 DevTools (F12)
   - 网络标签 (Network tab)

2. **验证配置**
   - 后端端口是否正确
   - API 基础 URL 是否正确
   - 环境变量是否生效

3. **检查权限**
   - server/uploads 目录是否可写
   - server/data 目录是否存在

4. **查看代码**
   - server/index.js 中的文件 API 实现
   - src/api/upload.js 中的上传逻辑
   - src/api/download.js 中的下载逻辑

---

**最后更新**: 2025-12-01  
**系统状态**: ✅ 核心功能完成，可进行端到端测试
