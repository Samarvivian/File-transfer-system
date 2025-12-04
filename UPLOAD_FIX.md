# 文件上传返回字段修复说明

## 问题分析

**用户报告**：上传成功后，上传结果显示：
```
文件 ID：undefined
文件名：undefined
文件大小：NaN undefined
上传时间：Invalid Date
```

**根本原因**：
前端代码访问的字段名与后端返回的字段名不匹配。

| 前端期望 | 后端实际返回 |
|---------|-----------|
| `uploadResult.fileId` | `uploadResult.id` |
| `uploadResult.fileName` | `uploadResult.originalName` |
| `uploadResult.fileSize` | `uploadResult.size` |
| `uploadResult.uploadTime` | `uploadResult.createdAt` |

## 修复内容

### 修改文件
**`src/views/FileUpload/FileUploadView.vue`** (第 500-530 行)

### 修改内容
```vue
<!-- 修改前 -->
<li class="mb-2">
  <strong>文件 ID：</strong>
  <code>{{ uploadResult.fileId }}</code>
</li>
<li class="mb-2">
  <strong>文件名：</strong>
  {{ uploadResult.fileName }}
</li>
<li class="mb-2">
  <strong>文件大小：</strong>
  {{ formatFileSize(uploadResult.fileSize) }}
</li>
<li class="mb-0">
  <strong>上传时间：</strong>
  {{ new Date(uploadResult.uploadTime).toLocaleString() }}
</li>

<!-- 修改后 -->
<li class="mb-2">
  <strong>文件 ID：</strong>
  <code>{{ uploadResult.id }}</code>
</li>
<li class="mb-2">
  <strong>文件名：</strong>
  {{ uploadResult.originalName }}
</li>
<li class="mb-2">
  <strong>文件大小：</strong>
  {{ formatFileSize(uploadResult.size) }}
</li>
<li class="mb-2">
  <strong>上传时间：</strong>
  {{ new Date(uploadResult.createdAt).toLocaleString() }}
</li>
<!-- 新增：显示分享信息 -->
<li v-if="uploadResult.sharedWith && uploadResult.sharedWith.length > 0" class="mb-0">
  <strong>已分享给：</strong>
  {{ uploadResult.sharedWith.length }} 个好友
</li>
```

## 后端返回的完整数据结构

```javascript
{
  id: "file_xxx",                    // 文件ID
  originalName: "document.pdf",      // 原始文件名
  storedName: "file_abc.bin",        // 服务器存储的文件名
  storedPath: "uploads/file_abc.bin", // 文件存储路径
  size: 1024,                        // 文件大小（字节）
  mimeType: "application/octet-stream", // 文件类型
  encryptedSessionKey: "...",        // 加密的会话密钥
  iv: "...",                         // 初始化向量
  uploaderId: "user_123",            // 上传者ID
  fileHash: "...",                   // 文件哈希
  sharedWith: [                      // 分享信息（新增）
    {
      userId: "user_456",
      encryptedSessionKey: "..."
    }
  ],
  createdAt: "2025-12-01T10:00:00Z"  // 上传时间（ISO 格式）
}
```

## 验证修复

**预期结果**：
上传文件并选择好友后，应该看到：

```
✅ 上传成功

文件 ID：file_abc123
文件名：document.pdf
文件大小：1.5 MB
上传时间：2025/12/1 10:00:00
已分享给：2 个好友
```

## 相关代码位置

- **前端显示**：`src/views/FileUpload/FileUploadView.vue` (第 500-530 行)
- **后端返回**：`server/index.js` POST `/api/files/upload` (第 885-905 行)
- **API 处理**：`src/api/upload.js` 中的 `uploadEncryptedFile()` 函数

## 后续改进

1. 考虑在前端添加"复制文件ID"按钮
2. 显示分享好友的具体名单
3. 添加"继续上传"或"返回列表"按钮

