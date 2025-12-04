# 文件分享功能测试指南

本文档说明如何测试文件分享加密功能。

## 概述

**文件分享功能流程**：
1. 用户 A 上传文件，并勾选分享给 用户 B
2. 系统用用户 A 自己的公钥和 用户 B 的公钥分别加密会话密钥
3. 用户 A 和用户 B 都可以用各自的私钥解密并查看文件

## 系统架构

### 数据结构

**uploads.json 元数据 (新增 sharedWith 字段)**：
```json
{
  "id": "file_123",
  "originalName": "document.pdf",
  "storedName": "file_abc.bin",
  "size": 1024,
  "mimeType": "application/octet-stream",
  "encryptedSessionKey": "base64_encoded_encrypted_key",
  "iv": "base64_encoded_iv",
  "uploaderId": "user_A_id",
  "sharedWith": [
    {
      "userId": "user_B_id",
      "encryptedSessionKey": "base64_encoded_encrypted_key_for_B"
    },
    {
      "userId": "user_C_id",
      "encryptedSessionKey": "base64_encoded_encrypted_key_for_C"
    }
  ],
  "createdAt": "2025-12-01T10:00:00Z"
}
```

### 端点变化

#### 1. POST /api/files/upload（已修改）
**新增支持 sharedWith 字段**：
```javascript
{
  encryptedFile: Blob,
  encryptedSessionKey: string,  // 用户自己的加密会话密钥
  iv: string,
  uploaderId: string,
  sharedWith: [                  // 新增字段
    {
      userId: "user_B_id",
      encryptedSessionKey: "..."  // 用用户B的公钥加密的会话密钥
    }
  ]
}
```

#### 2. GET /api/files/shared/with/:userId（新增）
**返回分享给特定用户的文件**：
```bash
GET http://localhost:3000/api/files/shared/with/user_B_id
```

**响应**：
```json
{
  "success": true,
  "count": 2,
  "files": [
    {
      "id": "file_123",
      "originalName": "document.pdf",
      "size": 1024,
      "mimeType": "application/octet-stream",
      "iv": "base64_encoded_iv",
      "encryptedSessionKey": "base64_encoded_encrypted_key_for_B",
      "uploaderId": "user_A_id",
      "createdAt": "2025-12-01T10:00:00Z",
      "sharedBy": "user_A_id"
    }
  ]
}
```

## 前端测试步骤

### 前置条件
1. 两个已注册的用户账号（用户 A 和用户 B）
2. 用户 A 和用户 B 已互为好友

### 测试场景 1：文件分享上传

**步骤**：
1. **用户 A 登录**
2. 进入"安全文件上传"页面
3. 选择一个文件（如 `test.pdf`）
4. 在"分享给好友"卡片中，勾选"用户 B"
5. 点击"上传加密文件"按钮
6. 等待上传完成，应该看到成功提示：`文件加密完成，已分享给 1 个好友，正在上传...`

**验证**：
- ✅ 上传成功，返回文件 ID
- ✅ `uploads.json` 中的文件记录包含 `sharedWith` 字段
- ✅ `sharedWith[0].userId === "user_B_id"`

### 测试场景 2：用户 B 查看分享文件

**步骤**：
1. **用户 B 登录**
2. 进入"文件下载"页面
3. 观察是否有新的"我的分享文件"选项卡
4. 点击"我的分享文件"应该看到用户 A 分享的 `test.pdf`

**验证**：
- ✅ 用户 B 可以看到分享的文件列表
- ✅ 文件显示分享者信息（用户 A）
- ✅ 文件的 `encryptedSessionKey` 是用用户 B 的公钥加密的

### 测试场景 3：用户 B 解密并下载分享文件

**步骤**：
1. **用户 B 登录**
2. 进入"文件下载"页面，选择分享文件
3. 点击下载按钮
4. 系统应该自动解密并下载文件

**验证**：
- ✅ 解密成功（使用用户 B 的私钥）
- ✅ 下载的文件内容与用户 A 上传的原始文件相同
- ✅ 文件名正确

## 后端 API 测试

### 测试 1：查询用户 B 的分享文件

```bash
curl -X GET "http://localhost:3000/api/files/shared/with/user_B_id" \
  -H "Content-Type: application/json"
```

**预期响应**：
```json
{
  "success": true,
  "count": 1,
  "files": [
    {
      "id": "file_123",
      "originalName": "test.pdf",
      "size": 1024,
      "encryptedSessionKey": "encrypted_for_user_B",
      "sharedBy": "user_A_id"
    }
  ]
}
```

### 测试 2：验证 sharedWith 数据结构

检查 `server/data/uploads.json`：
```bash
# 查看上传的文件元数据
cat server/data/uploads.json
```

应该看到：
```json
{
  "id": "file_123",
  "sharedWith": [
    {
      "userId": "user_B_id",
      "encryptedSessionKey": "..."
    }
  ]
}
```

## 常见问题排查

### 问题 1：上传时没有 sharedWith 字段
**可能原因**：
- 没有勾选好友
- FormData 未正确序列化 sharedWith

**解决**：
```javascript
// 检查 upload.js 中是否正确序列化了 sharedWith
if (uploadData.sharedWith && uploadData.sharedWith.length > 0) {
  formData.append('sharedWith', JSON.stringify(uploadData.sharedWith));
}
```

### 问题 2：分享文件查询返回空列表
**可能原因**：
- 用户 B 的 ID 不匹配
- 分享信息未正确保存

**解决**：
```bash
# 确认 uploads.json 中 sharedWith.userId 是否正确
cat server/data/uploads.json | grep -A 5 "sharedWith"
```

### 问题 3：解密失败
**可能原因**：
- 用用户 B 的私钥解密了用用户 A 的加密数据
- 会话密钥格式不匹配

**解决**：
- 确保前端使用 `encryptedSessionKey` 字段的值来解密
- 检查 IV 是否正确

## 数据流验证清单

- [ ] 用户 A 上传文件时，`encryptFileForFriends()` 生成了多个加密会话密钥
- [ ] 每个好友都有对应的 `encryptedSessionKey`
- [ ] 后端正确保存了 `sharedWith` 数据
- [ ] `GET /api/files/shared/with/:userId` 返回了正确的分享文件
- [ ] 用户 B 可以用自己的私钥解密分享的会话密钥
- [ ] 解密后的会话密钥与用户 A 的原始会话密钥相同
- [ ] 用解密的会话密钥成功解密了加密文件

## 下一步优化

1. **加密的分享列表**：分享列表本身也可以加密
2. **权限控制**：添加读/写/删除权限
3. **分享过期时间**：添加分享过期机制
4. **审计日志**：记录谁访问了哪些分享文件

