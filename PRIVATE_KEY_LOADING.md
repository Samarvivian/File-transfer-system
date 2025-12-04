# 私钥文件加载和文件解密指南

## 功能说明

为了支持接收方解密分享给他们的文件，系统现在支持：

1. **从文件加载私钥** - 用户可以上传之前导出的私钥文件
2. **自动私钥识别** - 支持 JSON、TXT、PEM 格式的私钥文件
3. **本地解密** - 使用加载的私钥在本地解密下载的文件

---

## 使用场景

### 场景 1：接收方需要解密分享文件

**前置条件：**
- 用户 A 已将文件分享给用户 B（在上传时选择了分享好友）
- 用户 B 已从某个备份中保存了私钥文件

**步骤：**

1. **用户 B 登录系统**
   - 进入"文件下载"页面

2. **上传私钥文件**
   - 在"加载私钥"卡片中，点击"选择私钥文件"按钮
   - 浏览并选择保存的私钥文件（支持格式：`.json`、`.txt`、`.pem`）
   - 系统显示"已加载私钥：filename.json"

3. **下载并解密文件**
   - 在文件列表中找到分享给用户 B 的文件
   - 点击"下载并解密"按钮
   - 系统自动使用加载的私钥解密文件

### 场景 2：支持的私钥文件格式

#### 格式 1：JSON 格式（推荐）

```json
{
  "userId": "user_123",
  "publicKey": "Kyber-768-public-key-base64-encoded...",
  "privateKey": "Kyber-768-private-key-base64-encoded...",
  "algorithm": "Kyber-768",
  "generatedAt": "2025-12-01T10:00:00.000Z",
  "keyId": "key_abc123"
}
```

系统会自动提取 `privateKey` 字段。

#### 格式 2：纯文本格式

直接在 `.txt` 文件中写入 Base64 编码的私钥字符串：

```
Kyber-768-private-key-base64-encoded-string-here...
```

系统会使用整个文件内容作为私钥。

#### 格式 3：PEM 格式

```
-----BEGIN PRIVATE KEY-----
Base64EncodedPrivateKeyContent...
-----END PRIVATE KEY-----
```

---

## 工作流程

### 文件分享和解密完整流程

```
┌─────────────────────────────────────────────────────────┐
│                       用户 A (发送方)                      │
├─────────────────────────────────────────────────────────┤
│ 1. 上传文件到服务器                                       │
│ 2. 选择分享好友 (用户 B)                                 │
│ 3. 系统用自己的私钥 + 好友(B)的公钥加密会话密钥          │
│ 4. 文件和加密密钥上传到服务器                            │
└─────────────────────────────────────────────────────────┘
                            ↓
                 文件和分享信息存储在服务器
                            ↓
┌─────────────────────────────────────────────────────────┐
│                       用户 B (接收方)                      │
├─────────────────────────────────────────────────────────┤
│ 1. 之前已保存/导出了自己的私钥文件                        │
│ 2. 登录系统进入"文件下载"页面                            │
│ 3. 在"加载私钥"卡片中上传私钥文件                        │
│ 4. 查看文件列表中的分享文件                              │
│ 5. 点击"下载并解密"                                     │
│ 6. 系统从服务器获取加密文件                              │
│ 7. 使用加载的私钥解密会话密钥                            │
│ 8. 使用会话密钥解密文件                                  │
│ 9. 验证文件哈希（如果可用）                              │
│ 10. 自动下载解密后的文件到用户本地                       │
└─────────────────────────────────────────────────────────┘
```

---

## 技术细节

### 私钥加载过程

```javascript
// 1. 读取选择的文件
const fileContent = await file.text();

// 2. 尝试解析 JSON
let privateKey = fileContent;
try {
  const keyData = JSON.parse(fileContent);
  if (keyData.privateKey) {
    privateKey = keyData.privateKey;
  }
} catch (e) {
  // 如果不是 JSON，使用文件内容本身
}

// 3. 验证私钥不为空
if (!privateKey || privateKey.trim().length === 0) {
  throw new Error('私钥文件为空');
}

// 4. 保存到 userStore
userStore.privateKey = privateKey.trim();
```

### 文件解密过程

```javascript
// 1. 下载加密文件和元数据
const downloadResult = await downloadEncryptedFile(fileId, { onProgress });

// 2. 使用加载的私钥解密会话密钥
const sessionKey = await decryptSessionKeyWithKyber(
  metadata.encryptedSessionKey,
  userStore.privateKey  // 使用加载的私钥
);

// 3. 使用会话密钥解密文件
const decryptedData = await decryptFileWithAES(
  encryptedBlob,
  sessionKey,
  iv
);

// 4. 自动下载解密后的文件
const url = URL.createObjectURL(decryptedBlob);
const link = document.createElement('a');
link.href = url;
link.download = fileName;
link.click();
```

---

## 功能特性

✅ **支持多种格式** - JSON、TXT、PEM 格式的私钥文件
✅ **自动格式识别** - 系统自动识别文件格式
✅ **本地处理** - 所有解密在客户端进行，服务器无法访问明文
✅ **进度显示** - 实时显示下载和解密进度
✅ **哈希校验** - 自动验证下载的文件完整性
✅ **错误提示** - 清晰的错误提示和指导信息

---

## 安全特性

🔒 **私钥不上传** - 加载的私钥仅在本地使用，不会发送到服务器
🔒 **本地解密** - 文件解密在客户端完成，服务器无法查看解密内容
🔒 **会话密钥加密** - 每个用户的会话密钥单独加密，只有相应的私钥能解密
🔒 **哈希校验** - 验证文件完整性，确保文件未被篡改

---

## 故障排查

### 问题 1：提示"未找到私钥"

**原因：**
- 用户没有上传私钥文件
- 账户配置中也没有私钥

**解决方案：**
1. 确认是否之前导出过私钥文件
2. 点击"选择私钥文件"按钮上传私钥
3. 如果没有私钥文件，可能需要重新生成密钥对

### 问题 2：提示"解密会话密钥失败"

**原因：**
- 上传的私钥与加密时使用的公钥不匹配
- 私钥文件损坏或格式不正确

**解决方案：**
1. 检查上传的是否是正确的私钥文件
2. 尝试删除并重新上传私钥文件
3. 检查私钥文件内容格式是否正确

### 问题 3：解密后文件打不开

**原因：**
- 文件可能在传输过程中损坏
- 哈希校验失败

**解决方案：**
1. 查看系统提示中的哈希校验结果
2. 如果提示"哈希校验失败"，尝试重新下载
3. 确保网络连接稳定

### 问题 4：选择文件按钮无响应

**原因：**
- 浏览器权限问题
- JavaScript 代码执行问题

**解决方案：**
1. 刷新页面重试
2. 尝试使用其他浏览器
3. 检查浏览器控制台是否有错误信息

---

## 相关文件

| 文件 | 修改内容 |
|------|--------|
| `src/views/FileDownload/FileDownloadView.vue` | 添加私钥加载 UI 和处理逻辑 |
| `src/utils/crypto.js` | decryptFile, decryptSessionKeyWithKyber 函数 |
| `src/api/download.js` | downloadEncryptedFile 函数 |

---

## 下一步

1. **测试私钥加载功能**
   - 导出一个私钥文件
   - 上传该私钥文件
   - 验证系统识别成功

2. **测试文件分享和解密**
   - 用户 A 上传文件并分享给用户 B
   - 用户 B 加载私钥并下载文件
   - 验证文件解密成功

3. **测试多种格式**
   - 测试 JSON 格式的私钥文件
   - 测试纯文本格式的私钥文件
   - 测试 PEM 格式的私钥文件

---

## 附录：导出私钥文件

### 方法 1：从账户设置导出

1. 进入"用户设置"或"账户安全"页面
2. 找到"导出密钥"选项
3. 点击"导出"
4. 系统生成 JSON 格式的密钥文件
5. 安全地保存该文件

### 方法 2：手动保存（调试模式）

打开浏览器开发者工具 (F12)，运行：

```javascript
const userStore = useUserStore();
const keyData = {
  userId: userStore.currentUser.userId,
  publicKey: userStore.publicKey,
  privateKey: userStore.privateKey,
  algorithm: 'Kyber-768',
  generatedAt: new Date().toISOString(),
  keyId: userStore.publicKeyId
};
console.log(JSON.stringify(keyData, null, 2));
// 复制输出内容保存为 .json 文件
```

**注意：** 此方法仅用于开发/测试环境，生产环境应使用正式的密钥导出功能。
