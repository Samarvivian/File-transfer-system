# 私钥加载和文件解密测试指南

## 功能测试清单

### 测试场景 1：加载 JSON 格式的私钥文件

**前置条件：**
- 已登录系统
- 在"文件下载"页面

**测试步骤：**

1. 准备测试数据（JSON 格式）
   ```json
   {
     "userId": "test_user_123",
     "publicKey": "test_public_key_base64...",
     "privateKey": "test_private_key_base64_very_long_string_here...",
     "algorithm": "Kyber-768",
     "generatedAt": "2025-12-01T10:00:00.000Z",
     "keyId": "key_abc123"
   }
   ```

2. 将上述内容保存为 `test_key.json`

3. 点击"选择私钥文件"按钮

4. 选择 `test_key.json` 文件

**预期结果：**
```
✅ 显示成功提示："私钥文件加载成功！文件名：test_key.json"
✅ "加载私钥"卡片显示："已加载私钥：test_key.json"
✅ userStore.privateKey 被设置为 JSON 中的 privateKey 值
✅ 后续下载时可以使用加载的私钥
```

---

### 测试场景 2：加载纯文本格式的私钥文件

**准备测试文件：**

1. 创建 `test_key.txt` 文件，内容为：
   ```
   test_private_key_base64_very_long_string_here_abcdefghijklmnopqrstuvwxyz123456789
   ```

2. 点击"选择私钥文件"按钮

3. 选择 `test_key.txt` 文件

**预期结果：**
```
✅ 显示成功提示："私钥文件加载成功！文件名：test_key.txt"
✅ "加载私钥"卡片显示："已加载私钥：test_key.txt"
✅ userStore.privateKey 被设置为文件的整个内容
```

---

### 测试场景 3：加载空文件处理

**测试步骤：**

1. 创建空文件 `empty.json` 或 `empty.txt`

2. 点击"选择私钥文件"按钮

3. 选择空文件

**预期结果：**
```
❌ 显示错误提示："私钥文件为空"
❌ 不加载任何私钥
✅ loadedPrivateKeyName.value 保持为空字符串
```

---

### 测试场景 4：完整的文件分享和解密流程

**前置条件：**
- 两个用户账户（User A 和 User B）
- User A 已上传文件并分享给 User B
- User B 已从某处获得了自己的私钥文件

**测试步骤：**

#### 步骤 1：User A 上传文件并分享

1. User A 登录系统
2. 进入"文件上传"页面
3. 选择一个文件（如 `test_document.pdf`）
4. 勾选"分享给好友"
5. 选择 User B 作为分享对象
6. 点击"上传文件"
7. 等待上传完成，记录下 **文件 ID**

**验证：**
```
✅ 上传成功
✅ 文件信息显示正确
✅ "已分享给：1 个好友" 显示
```

#### 步骤 2：User B 加载私钥

1. User B 登录系统
2. 进入"文件下载"页面
3. 点击"选择私钥文件"按钮
4. 上传 User B 的私钥文件

**验证：**
```
✅ 私钥加载成功
✅ 显示"已加载私钥：filename"
```

#### 步骤 3：User B 下载并解密文件

1. 在文件列表中找到 User A 分享的文件
2. 点击"下载并解密"按钮
3. 观察进度显示
4. 等待下载和解密完成

**验证：**
```
✅ 显示下载进度（0-100%）
✅ 转为解密进度
✅ 最终显示"已完成"
✅ 文件自动下载到本地
✅ 下载的文件可以正常打开
```

---

### 测试场景 5：私钥不匹配处理

**测试步骤：**

1. User B 上传错误的私钥文件（不是自己的私钥）
2. 尝试下载 User A 分享的文件
3. 点击"下载并解密"

**预期结果：**
```
❌ 显示错误提示："解密会话密钥失败，可能是密钥不匹配或数据已损坏"
❌ 下载状态显示"失败"
✅ 不会下载任何文件
```

---

## 调试信息收集

### 检查点 1：私钥是否正确加载

打开浏览器开发者工具 (F12)，在 Console 中运行：

```javascript
import { useUserStore } from '@/stores/user';
const userStore = useUserStore();
console.log('Current Private Key:', userStore.privateKey);
console.log('Key Pair:', userStore.keyPair);
```

**预期输出：**
```
Current Private Key: test_private_key_base64_very_long_string_here...
Key Pair: {
  privateKey: "test_private_key_base64_very_long_string_here...",
  publicKey: "...",
  algorithm: "Kyber-768"
}
```

### 检查点 2：文件下载和解密过程

在 Network 标签查看：

1. **GET /api/files/{fileId}** - 检查响应
   ```json
   {
     "success": true,
     "data": {
       "file": "Blob containing encrypted file",
       "metadata": {
         "id": "file_xxx",
         "originalName": "test_document.pdf",
         "encryptedSessionKey": "base64_encoded_encrypted_key...",
         "iv": "base64_encoded_iv...",
         "fileHash": "sha256_hash_hex...",
         "uploaderId": "user_a_id",
         "sharedWith": [
           {
             "userId": "user_b_id",
             "encryptedSessionKey": "user_b_specific_encrypted_key..."
           }
         ]
       }
     }
   }
   ```

2. **查看文件下载状态**
   - 下载进度应该从 0 递增到 100
   - 解密进度应该显示"解密中..."
   - 最后显示完成状态

### 检查点 3：错误日志

在 Console 中查看是否有错误信息：

```
✅ 应该看到正常的操作日志
❌ 不应该看到 JavaScript 错误（红色信息）
```

---

## 常见问题和解决方案

### Q1：选择文件按钮点击无反应

**可能原因：**
1. triggerPrivateKeySelection 函数未正确绑定
2. privateKeyInput ref 为 null

**解决方案：**
```javascript
// 在浏览器控制台检查
const fileInput = document.querySelector('input[type="file"]');
console.log('File input element:', fileInput);
console.log('File input visibility:', window.getComputedStyle(fileInput));
```

### Q2：加载文件后显示"未加载私钥"

**可能原因：**
1. 文件读取失败
2. userStore.keyPair 未正确更新

**解决方案：**
```javascript
// 检查 loadedPrivateKeyName 变量
console.log('loadedPrivateKeyName:', vm.loadedPrivateKeyName);
console.log('loadedPrivateKey length:', vm.loadedPrivateKey.length);
```

### Q3：解密文件时提示"解密会话密钥失败"

**可能原因：**
1. 上传的私钥与加密时的公钥不匹配
2. 密钥文件格式不正确
3. 文件已损坏

**解决方案：**
```javascript
// 验证私钥格式
const privateKey = userStore.privateKey;
console.log('Private key preview:', privateKey.substring(0, 50) + '...');
console.log('Private key length:', privateKey.length);
console.log('Private key starts with valid base64:', /^[A-Za-z0-9+/=]+$/.test(privateKey.substring(0, 100)));
```

### Q4：下载的文件无法打开

**可能原因：**
1. 解密失败
2. 文件哈希校验失败
3. 文件类型识别错误

**解决方案：**
查看"状态"列中的哈希校验结果：
- ✅ 哈希校验通过 - 文件完整，问题可能在其他地方
- ❌ 哈希校验失败 - 文件在传输中被修改或损坏

---

## 完整测试报告模板

```
测试日期：2025-12-01
测试环境：[Windows/Mac/Linux] + [Chrome/Firefox/Safari]
测试用户：User A (发送方), User B (接收方)

测试场景 1：JSON 私钥加载
  - [ ] 文件选择成功
  - [ ] JSON 解析正确
  - [ ] 私钥存储正确
  - [ ] 显示成功提示

测试场景 2：纯文本私钥加载
  - [ ] 文件选择成功
  - [ ] 内容读取正确
  - [ ] 私钥存储正确
  - [ ] 显示成功提示

测试场景 3：空文件处理
  - [ ] 识别为空文件
  - [ ] 显示错误提示
  - [ ] 不加载任何数据

测试场景 4：完整分享和解密
  - [ ] User A 上传成功
  - [ ] 分享信息正确
  - [ ] User B 加载私钥成功
  - [ ] User B 下载成功
  - [ ] 文件解密成功
  - [ ] 文件可以打开
  - [ ] 哈希校验通过

测试场景 5：私钥不匹配
  - [ ] 识别私钥不匹配
  - [ ] 显示适当的错误提示
  - [ ] 未生成损坏的文件

总体结果：[通过 / 有问题]
```

---

## 相关文件

| 文件 | 功能 |
|------|------|
| `src/views/FileDownload/FileDownloadView.vue` | 私钥加载 UI 和逻辑 |
| `src/stores/user.js` | 用户状态管理（keyPair 存储） |
| `src/utils/crypto.js` | decryptFile, decryptSessionKeyWithKyber |
| `src/api/download.js` | downloadEncryptedFile |

---

## 下一步

1. ✅ 添加私钥文件加载功能到 FileDownloadView.vue
2. ⏳ 测试私钥文件加载功能
3. ⏳ 测试完整的文件分享和解密流程
4. ⏳ 修复任何发现的问题
5. ⏳ 添加"导出私钥"功能（如需要）
6. ⏳ 添加"安全的私钥备份"提示和指引
