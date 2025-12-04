# 私钥加载功能 - 快速参考指南

## 🎯 核心功能

接收方可以上传本地保存的私钥文件来解密分享给他们的文件。

---

## 🔧 技术实现

### 位置
`src/views/FileDownload/FileDownloadView.vue` - "加载私钥"卡片

### 核心函数

```javascript
// 1. 触发文件选择
triggerPrivateKeySelection()

// 2. 处理文件选择和私钥加载
handlePrivateKeyFileSelected(event)
  ├─ 读取文件内容
  ├─ 识别格式（JSON/TXT/PEM）
  ├─ 提取私钥
  ├─ 更新 userStore.keyPair.privateKey
  └─ 显示成功提示
```

### 支持的格式

| 格式 | 扩展名 | 说明 |
|------|--------|------|
| JSON | .json | 完整密钥对 JSON 文件 |
| 纯文本 | .txt | Base64 编码的私钥 |
| PEM | .pem | PEM 格式的私钥 |

---

## 📋 使用流程

### User A (发送方)
```
1. 上传文件
2. 选择分享好友 (User B)
3. 系统自动加密并分享
```

### User B (接收方)
```
1. 进入"文件下载"页面
2. 点击"选择私钥文件"
3. 上传保存的私钥文件
   ↓
   显示："已加载私钥：filename.json"
4. 在文件列表中找到分享文件
5. 点击"下载并解密"
   ↓
   自动下载解密后的文件
```

---

## ✨ UI 界面

```
┌─────────────────────────────────────────────────┐
│  加载私钥                                        │
├─────────────────────────────────────────────────┤
│                                                  │
│ 如果您之前导出过私钥文件（.json或.txt格式），  │
│ 可以在这里上传私钥文件来解密分享给您的文件。  │
│                                                  │
│ [选择私钥文件] 按钮                             │
│                                                  │
│ 状态显示：                                       │
│ ✓ 已加载私钥：my_key.json                       │
│ 或                                               │
│ ℹ 状态：使用账户私钥 / 未加载私钥              │
│                                                  │
└─────────────────────────────────────────────────┘
```

---

## 🔐 安全特性

- ✅ 私钥在客户端处理，不上传到服务器
- ✅ 所有解密操作在本地完成
- ✅ 支持多种私钥文件格式
- ✅ 自动验证私钥完整性
- ✅ 清晰的错误提示

---

## 🔍 关键代码片段

### 状态变量
```javascript
const loadedPrivateKey = ref('');        // 加载的私钥
const loadedPrivateKeyName = ref('');    // 文件名
const privateKeyInput = ref(null);       // 文件输入元素
const isLoadingPrivateKey = ref(false);  // 加载中
```

### 文件格式识别
```javascript
let privateKey = fileContent;
try {
  const keyData = JSON.parse(fileContent);
  if (keyData.privateKey) {
    privateKey = keyData.privateKey;  // JSON 格式
  }
} catch (e) {
  // 使用原始内容（纯文本/PEM）
}
```

### 私钥保存
```javascript
// 更新 store
if (userStore.keyPair) {
  userStore.keyPair.privateKey = privateKey.trim();
} else {
  userStore.keyPair = {
    privateKey: privateKey.trim(),
    publicKey: userStore.publicKey,
    algorithm: 'Kyber-768',
  };
}
```

---

## 📊 数据流

```
用户选择文件
    ↓
handlePrivateKeyFileSelected(event)
    ↓
读取文件内容 (.text())
    ↓
尝试 JSON 解析
    ├─ 成功：提取 privateKey 字段
    └─ 失败：使用原始内容
    ↓
验证私钥非空
    ↓
保存到 loadedPrivateKey 和 userStore
    ↓
显示成功提示
    ↓
用户下载文件时
    ↓
handleDownload() 使用加载的私钥
    ↓
解密文件
    ↓
自动下载
```

---

## ⚠️ 常见问题

### Q: 选择文件按钮无反应？
**A:** 检查浏览器控制台是否有错误，或刷新页面重试。

### Q: 加载失败显示"私钥文件为空"？
**A:** 确保文件不为空，且格式正确。

### Q: 解密时失败"密钥不匹配"？
**A:** 确保上传的是正确的私钥文件（与分享时的公钥对应）。

### Q: 下载的文件无法打开？
**A:** 查看是否有哈希校验失败提示，或尝试重新下载。

---

## 📁 文件位置

| 文件 | 内容 |
|------|------|
| `src/views/FileDownload/FileDownloadView.vue` | 私钥加载实现 |
| `PRIVATE_KEY_LOADING.md` | 完整功能说明 |
| `TEST_PRIVATE_KEY_LOADING.md` | 测试指南 |
| `PRIVATE_KEY_LOADING_IMPLEMENTATION.md` | 实现详解 |

---

## 🚀 快速开始

### 第一步：导出私钥
从系统中导出或保存自己的私钥文件

### 第二步：加载私钥
```
进入文件下载页面
  → 点击"选择私钥文件"
  → 选择导出的私钥文件
  → 看到"已加载私钥"提示
```

### 第三步：下载并解密
```
找到分享给您的文件
  → 点击"下载并解密"
  → 系统自动解密并下载
```

---

## ✅ 功能检查清单

- [x] 私钥文件加载 UI
- [x] JSON 格式识别
- [x] 纯文本格式识别
- [x] PEM 格式支持
- [x] 私钥保存到 userStore
- [x] 错误提示
- [x] 成功反馈
- [ ] 测试（待进行）
- [ ] 端到端验证（待进行）

---

## 📞 相关文档

- **完整说明**：`PRIVATE_KEY_LOADING.md`
- **测试指南**：`TEST_PRIVATE_KEY_LOADING.md`
- **实现详解**：`PRIVATE_KEY_LOADING_IMPLEMENTATION.md`
- **上传修复**：`UPLOAD_FIX.md`
- **分享测试**：`SHARING_TEST.md`

---

## 🎓 学习路径

1. 阅读本文档（5 分钟）了解概览
2. 阅读 `PRIVATE_KEY_LOADING.md`（15 分钟）了解详细功能
3. 按 `TEST_PRIVATE_KEY_LOADING.md` 进行测试（30 分钟）
4. 查看 `PRIVATE_KEY_LOADING_IMPLEMENTATION.md`（10 分钟）理解实现细节

---

**版本：** v1.0.0  
**日期：** 2025-12-01  
**状态：** 功能完成，等待测试
