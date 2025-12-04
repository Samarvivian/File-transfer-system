# 私钥文件加载功能实现总结

## 功能概述

为了解决接收方无法正确解密分享文件的问题，已经在文件下载页面添加了**私钥文件加载功能**。

用户现在可以：
1. ✅ 上传本地保存的私钥文件（JSON/TXT/PEM 格式）
2. ✅ 系统自动识别和解析私钥格式
3. ✅ 使用加载的私钥解密分享给他们的文件
4. ✅ 在本地完成所有解密操作（服务器无法访问明文）

---

## 实现细节

### 1. UI 组件变化

#### 文件下载页面新增"加载私钥"卡片

位置：`src/views/FileDownload/FileDownloadView.vue` - 在提示信息和文件列表之间

**界面元素：**
```
┌─────────────────────────────────────────────────────┐
│ 加载私钥                                             │
├─────────────────────────────────────────────────────┤
│ 左侧：                                                │
│  如果您之前导出过私钥文件（.json或.txt格式），     │
│  可以在这里上传私钥文件来解密分享给您的文件。     │
│                                                       │
│  [选择私钥文件]  按钮                                │
│                                                       │
│ 右侧：                                                │
│  已加载私钥：filename.json  ✓                        │
│  或者                                                │
│  状态：使用账户私钥 / 未加载私钥                    │
└─────────────────────────────────────────────────────┘
```

### 2. 状态变量

新增的响应式变量（`src/views/FileDownload/FileDownloadView.vue`）：

```javascript
// 私钥文件加载状态
const loadedPrivateKey = ref('');           // 加载的私钥内容
const loadedPrivateKeyName = ref('');       // 加载的私钥文件名
const privateKeyInput = ref(null);          // 私钥文件输入 DOM 元素
const isLoadingPrivateKey = ref(false);     // 加载中标志
```

### 3. 核心函数

#### 函数 1：triggerPrivateKeySelection()

**作用：** 触发文件选择对话框

```javascript
const triggerPrivateKeySelection = () => {
  if (privateKeyInput.value) {
    privateKeyInput.value.click();
  }
};
```

#### 函数 2：handlePrivateKeyFileSelected(event)

**作用：** 处理选择的私钥文件，读取内容并保存到 store

**流程：**
```
1. 读取选择的文件内容 (.text() 方法)
   ↓
2. 尝试解析为 JSON
   - 如果成功，提取 privateKey 字段
   - 如果失败，使用整个文件内容
   ↓
3. 验证私钥不为空
   ↓
4. 保存到状态变量和 userStore
   - loadedPrivateKey.value = privateKey
   - loadedPrivateKeyName.value = fileName
   - userStore.keyPair.privateKey = privateKey
   ↓
5. 显示成功提示
   ↓
6. 清空文件输入，准备下一次选择
```

**关键代码：**
```javascript
// 支持的文件格式处理
let privateKey = fileContent;
try {
  const keyData = JSON.parse(fileContent);
  if (keyData.privateKey) {
    privateKey = keyData.privateKey;
  }
} catch (e) {
  // 使用原始文件内容（纯文本或 PEM 格式）
}

// 更新 userStore 的私钥
if (userStore.keyPair) {
  userStore.keyPair.privateKey = privateKey.trim();
} else {
  userStore.keyPair = {
    privateKey: privateKey.trim(),
    publicKey: userStore.publicKey,
    algorithm: userStore.algorithm || 'Kyber-768',
  };
}
```

### 4. 隐藏的文件输入元素

```html
<input
  ref="privateKeyInput"
  type="file"
  accept=".json,.txt,.pem"
  style="display: none"
  @change="handlePrivateKeyFileSelected"
/>
```

---

## 工作流程

### 完整的文件分享和解密流程

```
┌─────────────────────────────────────────────┐
│  User A (发送方)                             │
├─────────────────────────────────────────────┤
│                                              │
│  1. 上传文件到服务器                        │
│     uploadEncryptedFile(file, metadata)     │
│                                              │
│  2. 选择分享好友 (User B)                    │
│     selectedFriendsForSharing = [User B]    │
│                                              │
│  3. 使用加密函数                             │
│     encryptFileForFriends(                 │
│       file,                                │
│       userA.publicKey,       // 自己的公钥  │
│       [userB.publicKey]      // 好友的公钥  │
│     )                                       │
│                                              │
│  4. 返回加密数据                             │
│     {                                       │
│       encryptedFile: Blob,                 │
│       ownEncryptedSessionKey: string,      │
│       sharedWith: [{                       │
│         userId: 'userB',                   │
│         encryptedSessionKey: string        │
│       }]                                    │
│     }                                       │
│                                              │
│  5. 上传到服务器                             │
│     服务器保存 sharedWith 信息              │
│                                              │
└─────────────────────────────────────────────┘
         ↓ 文件和分享信息存储在服务器 ↓
┌─────────────────────────────────────────────┐
│  User B (接收方)                             │
├─────────────────────────────────────────────┤
│                                              │
│  1. 登录系统                                 │
│                                              │
│  2. 进入文件下载页面                         │
│                                              │
│  ┌──────────────────────────────┐           │
│  │ 加载私钥卡片                  │           │
│  ├──────────────────────────────┤           │
│  │ [选择私钥文件] 按钮           │           │
│  │                              │           │
│  │ 已加载私钥：my_key.json  ✓  │           │
│  └──────────────────────────────┘           │
│                                              │
│  3. 加载本地私钥文件                         │
│     handlePrivateKeyFileSelected(event)     │
│                                              │
│     读取文件内容 → 解析格式                 │
│     ↓                                       │
│     userStore.keyPair.privateKey =          │
│     loadedPrivateKey                        │
│                                              │
│  4. 查看文件列表                             │
│     getFileList() 或                        │
│     getSharedFileList(userB.userId)        │
│                                              │
│  5. 下载并解密文件                           │
│     handleDownload(file)                    │
│                                              │
│     a) 下载加密文件                          │
│        downloadEncryptedFile(fileId)        │
│                                              │
│     b) 用加载的私钥解密会话密钥             │
│        decryptSessionKeyWithKyber(          │
│          metadata.encryptedSessionKey,      │
│          userStore.privateKey  ← 加载的!    │
│        )                                    │
│                                              │
│     c) 用会话密钥解密文件                   │
│        decryptFileWithAES(                 │
│          encryptedBlob,                    │
│          sessionKey,                       │
│          iv                                │
│        )                                    │
│                                              │
│     d) 验证文件哈希                          │
│        verifyFileHash(decryptedFile)       │
│                                              │
│     e) 自动下载到本地                       │
│        createObjectURL() + link.click()    │
│                                              │
└─────────────────────────────────────────────┘
```

---

## 支持的私钥文件格式

### 格式 1：JSON 格式（推荐）

```json
{
  "userId": "user_123",
  "publicKey": "Kyber-768-public-key-base64-...",
  "privateKey": "Kyber-768-private-key-base64-...",
  "algorithm": "Kyber-768",
  "generatedAt": "2025-12-01T10:00:00.000Z",
  "keyId": "key_abc123"
}
```

**解析方式：** 自动提取 `privateKey` 字段

### 格式 2：纯文本格式

```
Kyber-768-private-key-base64-string-here-very-long-string...
```

**解析方式：** 直接使用文件内容

### 格式 3：PEM 格式

```
-----BEGIN PRIVATE KEY-----
Base64EncodedContent...
-----END PRIVATE KEY-----
```

**解析方式：** 使用文件内容（包括 PEM 包装）

---

## 与其他组件的集成

### userStore 中的 keyPair 结构

修改前：
```javascript
// store 中 privateKey 是只读的 getter
const privateKey = (state) => state.keyPair?.privateKey || null;
```

修改后：
```javascript
// 可以直接修改 keyPair 对象中的 privateKey
userStore.keyPair.privateKey = loadedPrivateKey;

// 或创建新的 keyPair 对象
userStore.keyPair = {
  privateKey: loadedPrivateKey,
  publicKey: existingPublicKey,
  algorithm: 'Kyber-768',
};
```

### 与 handleDownload 的集成

`handleDownload` 函数现在可以使用：
- 用户账户中的原始私钥，或
- 用户新加载的私钥文件

```javascript
// handleDownload 函数中
const decryptResult = await decryptFile(
  encryptedBlob,
  metadata.encryptedSessionKey,
  metadata.iv,
  userStore.privateKey,  // ← 可以是加载的私钥
  metadata.fileName
);
```

---

## 安全特性

✅ **私钥本地处理**
- 私钥文件在客户端读取，不上传到服务器
- 所有解密操作在客户端完成

✅ **多种格式支持**
- 支持用户以不同格式保存私钥
- 系统自动识别格式

✅ **错误处理**
- 检测空文件
- 验证私钥格式
- 提供清晰的错误提示

✅ **用户体验**
- 隐藏的文件输入，点击按钮打开
- 实时显示加载状态
- 成功加载后显示文件名

---

## 文件修改清单

| 文件 | 修改内容 |
|------|--------|
| `src/views/FileDownload/FileDownloadView.vue` | **新增** 私钥加载状态变量、triggerPrivateKeySelection()、handlePrivateKeyFileSelected() 函数；**新增** UI 卡片和隐藏文件输入 |
| `PRIVATE_KEY_LOADING.md` | **新增** 私钥加载功能完整说明 |
| `TEST_PRIVATE_KEY_LOADING.md` | **新增** 私钥加载功能测试指南 |

---

## 使用指南

### 步骤 1：导出私钥文件

用户需要从系统中导出或保存自己的私钥。可选方式：
- 从"账户设置"中导出
- 从浏览器中复制（开发者工具）

### 步骤 2：上传私钥文件

1. 进入"文件下载"页面
2. 在"加载私钥"卡片中点击"选择私钥文件"
3. 选择之前保存的私钥文件

### 步骤 3：下载并解密文件

1. 在文件列表中找到分享给你的文件
2. 点击"下载并解密"按钮
3. 文件自动下载到本地

---

## 测试建议

参考 `TEST_PRIVATE_KEY_LOADING.md` 中的完整测试指南，包括：

1. 测试 JSON 格式私钥加载
2. 测试纯文本格式私钥加载
3. 测试空文件处理
4. 测试完整的分享和解密流程
5. 测试私钥不匹配的错误处理

---

## 常见问题

### Q1：加载私钥后仍然无法解密？

**可能原因：**
- 上传的私钥与分享时使用的公钥不匹配
- 私钥文件格式不正确

**解决方案：**
- 确保上传的是正确的私钥文件
- 尝试重新加载
- 检查错误提示信息

### Q2：文件下载后无法打开？

**可能原因：**
- 解密失败
- 文件在传输中损坏
- 哈希校验失败

**解决方案：**
- 查看系统提示中的哈希校验结果
- 尝试重新下载
- 检查网络连接

### Q3：为什么要上传私钥文件？

**解释：**
- 接收方需要用自己的私钥来解密分享的文件
- 如果系统中没有存储接收方的私钥，需要上传保存的私钥文件
- 所有解密操作在客户端完成，服务器无法访问

---

## 相关技术文档

- `PRIVATE_KEY_LOADING.md` - 私钥加载功能说明
- `TEST_PRIVATE_KEY_LOADING.md` - 测试指南
- `UPLOAD_FIX.md` - 上传结果显示修复
- `SHARING_TEST.md` - 文件分享测试说明
- `src/utils/crypto.js` - 加密解密函数
- `src/views/FileDownload/FileDownloadView.vue` - 文件下载页面

---

## 下一步

1. ✅ **实现私钥加载功能** - 已完成
2. 🔄 **测试私钥加载功能** - 等待测试
3. ⏳ **测试完整的文件分享流程** - 需要在实际环境中测试
4. ⏳ **修复任何发现的问题**
5. ⏳ **添加导出私钥功能**（如需要）
6. ⏳ **完成后端健康检查和高级功能测试**

---

## 版本信息

- **功能版本：** v1.0.0
- **实现日期：** 2025-12-01
- **测试状态：** 准备测试
- **文档状态：** 完成

