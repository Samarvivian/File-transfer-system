# 文件上传修复测试指南

## 修复说明

### 问题
用户上传文件后，成功提示显示：
```
文件 ID：undefined
文件名：undefined  
文件大小：NaN undefined
上传时间：Invalid Date
```

### 根本原因
前端模板访问的字段名与后端返回的字段名不匹配：

| 问题字段名 | 正确字段名 |
|----------|----------|
| `uploadResult.fileId` ❌ | `uploadResult.id` ✅ |
| `uploadResult.fileName` ❌ | `uploadResult.originalName` ✅ |
| `uploadResult.fileSize` ❌ | `uploadResult.size` ✅ |
| `uploadResult.uploadTime` ❌ | `uploadResult.createdAt` ✅ |

### 解决方案
已修改 `src/views/FileUpload/FileUploadView.vue` 的上传结果显示部分，使用正确的字段名。

---

## 测试步骤

### 测试场景 1：不分享的上传（基础测试）

**前置条件**：
- 已登录系统
- 已加载到文件上传页面

**步骤**：
1. 点击"选择文件"
2. 选择任意文件（如 `.txt` 或 `.pdf`）
3. **不勾选**"分享给好友"
4. 点击"上传文件"
5. 等待上传完成

**预期结果**：
```
✅ 上传成功
  文件 ID：file_xxx（应该显示真实ID，不是 undefined）
  文件名：filename.ext（应该显示真实文件名，不是 undefined）
  文件大小：1.5 MB（应该显示格式化的大小，不是 NaN undefined）
  上传时间：2025/12/1 10:00:00（应该显示可读的日期，不是 Invalid Date）
```

**验证**：
- [ ] 文件 ID 正确显示（不是 undefined）
- [ ] 文件名正确显示
- [ ] 文件大小格式正确（数字 + 单位）
- [ ] 上传时间格式正确（日期时间）

---

### 测试场景 2：分享上传（完整功能测试）

**前置条件**：
- 至少有一个好友已添加
- 该好友已发送了好友请求并被接受

**步骤**：
1. 点击"选择文件"
2. 选择任意文件
3. **勾选"分享给好友"**
4. 在弹出的好友列表中，选中至少一个好友
5. 点击"上传文件"
6. 等待"正在加密文件..."→"上传完成"

**预期结果**：
```
✅ 上传成功
  文件 ID：file_xxx
  文件名：filename.ext
  文件大小：1.5 MB
  上传时间：2025/12/1 10:00:00
  已分享给：2 个好友  ← 新增显示
```

**验证**：
- [ ] 所有字段正确显示（同场景1）
- [ ] 显示"已分享给：N 个好友"
- [ ] N 值与选择的好友数量相符

---

### 测试场景 3：后端数据验证

**步骤**：
1. 打开浏览器开发者工具（F12）
2. 切换到"Network"标签
3. 执行"测试场景 1"或"测试场景 2"
4. 找到 `POST /api/files/upload` 的响应
5. 检查响应 JSON

**预期响应格式**：
```json
{
  "success": true,
  "message": "文件上传成功",
  "data": {
    "id": "file_abc123",
    "originalName": "document.pdf",
    "storedName": "file_xyz.bin",
    "storedPath": "uploads/file_xyz.bin",
    "size": 1024000,
    "mimeType": "application/octet-stream",
    "uploaderId": "user_123",
    "createdAt": "2025-12-01T10:00:00.000Z",
    "iv": "...",
    "encryptedSessionKey": "...",
    "fileHash": "...",
    "sharedWith": [
      {
        "userId": "user_456",
        "encryptedSessionKey": "..."
      }
    ]
  }
}
```

**验证**：
- [ ] 响应包含 `data.id`
- [ ] 响应包含 `data.originalName`
- [ ] 响应包含 `data.size`（数字类型）
- [ ] 响应包含 `data.createdAt`（有效的 ISO 日期格式）
- [ ] 如果分享，`sharedWith` 数组包含好友信息

---

## 修复验证清单

### 前端显示
- [ ] 文件 ID 不再显示 "undefined"
- [ ] 文件名不再显示 "undefined"
- [ ] 文件大小不再显示 "NaN undefined"
- [ ] 上传时间不再显示 "Invalid Date"
- [ ] 所有值都正确显示

### 分享功能
- [ ] 选择好友时，前端正确识别
- [ ] 上传时发送 `sharedWith` 数据到后端
- [ ] 后端返回的 `sharedWith` 数组显示正确
- [ ] 显示"已分享给：N 个好友"

### 后端响应
- [ ] 字段名称正确（id, originalName, size, createdAt）
- [ ] 字段值的数据类型正确
- [ ] 分享信息正确保存和返回

---

## 常见问题排查

### Q: 仍然显示 "undefined"

**可能原因**：
1. 页面缓存没有刷新
   - 解决：Ctrl+Shift+Delete 清除缓存，或使用隐身窗口
2. 代码修改没有应用
   - 解决：检查文件是否正确保存，重新启动开发服务器

**检查命令**：
```bash
# 检查修改是否保存
grep -n "uploadResult.id" src/views/FileUpload/FileUploadView.vue
# 应该能找到该行代码
```

### Q: 显示 "Invalid Date"

**可能原因**：
1. `createdAt` 不是有效的 ISO 日期格式
   - 检查：打开开发者工具，查看响应中 `createdAt` 的值
   - 应该类似：`"2025-12-01T10:00:00.000Z"`

2. 后端没有返回 `createdAt`
   - 检查：`server/index.js` 第 885-905 行

### Q: 显示 "NaN undefined"

**可能原因**：
1. `size` 字段为 undefined 或不是数字
   - 解决：检查后端是否返回了 `size` 字段，且值是数字

2. `formatFileSize()` 函数问题
   - 解决：检查该函数是否正确处理传入的参数

---

## 相关文件

| 文件 | 修改内容 |
|------|--------|
| `src/views/FileUpload/FileUploadView.vue` | 模板显示部分（第 500-530 行）|
| `server/index.js` | POST /api/files/upload 返回数据 |
| `src/api/upload.js` | 上传 API 处理 |

---

## 验证完成

当以下所有条件都满足时，修复验证完成：

✅ 场景 1：不分享上传 - 所有字段正确显示
✅ 场景 2：分享上传 - 所有字段正确显示 + 显示分享数量
✅ 场景 3：后端响应 - JSON 格式正确，字段名称正确

---

## 后续步骤

如果验证通过，可以进行以下测试：

1. **文件列表测试**
   - 上传文件后，在"我的文件"中查看是否显示
   - 检查文件大小、上传时间是否正确

2. **文件分享测试**
   - 用好友账户登录
   - 查看"我的文件"中的"已分享给我"部分
   - 验证能否看到分享的文件

3. **文件下载测试**
   - 尝试下载自己上传的文件
   - 验证下载后的文件是否可解密

4. **后端功能测试**
   - Range 请求支持
   - 文件删除功能
   - 身份验证机制

