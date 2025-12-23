<script setup>
import { ref, onMounted, computed } from "vue";
import { useRouter } from "vue-router";
import { useUserStore } from "@/stores/user";
import MaterialButton from "@/components/MaterialButton.vue";
import MaterialBadge from "@/components/MaterialBadge.vue";
import MaterialAlert from "@/components/MaterialAlert.vue";
import { getSharedFiles } from "@/api/share";
import { decryptSessionKeyWithKyber } from "@/utils/crypto";

const router = useRouter();
const userStore = useUserStore();

// 状态管理
const sharedFiles = ref([]);
const isLoadingFiles = ref(false);
const showAlert = ref(false);
const alertMessage = ref("");
const alertType = ref("info");

// 解密相关
const decryptingFileId = ref(null);
const showImportKeyModal = ref(false);
const importedPrivateKey = ref(null);

// 删除相关
const deletingShareId = ref(null);

// 计算属性 - 未读文件数量
const unreadCount = computed(() => {
  return sharedFiles.value.filter(file => !file.isRead).length;
});

// 显示提示信息
const showAlertMessage = (message, type = "info") => {
  alertMessage.value = message;
  alertType.value = type;
  showAlert.value = true;
  setTimeout(() => {
    showAlert.value = false;
  }, 3000);
};

// 加载好友分享的文件列表
const loadSharedFiles = async () => {
  if (!userStore.userId) {
    showAlertMessage("请先登录", "error");
    return;
  }

  isLoadingFiles.value = true;
  try {
    const result = await getSharedFiles(userStore.userId);
    
    if (result.success) {
      sharedFiles.value = result.data || [];
      showAlertMessage(`加载了 ${sharedFiles.value.length} 个分享文件`, "success");
    } else {
      showAlertMessage(result.message || "加载分享文件失败", "error");
    }
  } catch (error) {
    console.error("加载分享文件失败:", error);
    showAlertMessage("加载分享文件失败: " + error.message, "error");
  } finally {
    isLoadingFiles.value = false;
  }
};

// 导入私钥文件
const handleImportPrivateKey = async (event) => {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = async (e) => {
    try {
      const keyData = JSON.parse(e.target.result);
      
      // 检查是否是加密的密钥文件
      if (keyData.kem && keyData.kem.ciphertext) {
        // 这是加密的密钥文件,需要密码解密
        const password = prompt("请输入解密密钥的密码:");
        if (!password) {
          showAlertMessage("需要密码才能导入加密的密钥", "warning");
          return;
        }
        
        try {
          // 解密 Kyber 私钥
          const enc = new TextEncoder();
          const pwdBytes = enc.encode(password);
          const saltBytes = new Uint8Array(
            atob(keyData.kem.kdfParams.salt).split("").map(c => c.charCodeAt(0))
          );
          
          // 使用 PBKDF2 派生密钥
          const baseKey = await crypto.subtle.importKey(
            "raw",
            pwdBytes,
            { name: "PBKDF2" },
            false,
            ["deriveKey"]
          );
          
          const aesKey = await crypto.subtle.deriveKey(
            {
              name: "PBKDF2",
              salt: saltBytes,
              iterations: keyData.kem.kdfParams.iterations,
              hash: keyData.kem.kdfParams.hash,
            },
            baseKey,
            { name: "AES-GCM", length: 256 },
            false,
            ["decrypt"]
          );
          
          // 解密密文
          const ivBytes = new Uint8Array(
            atob(keyData.kem.iv).split("").map(c => c.charCodeAt(0))
          );
          const ciphertextBytes = new Uint8Array(
            atob(keyData.kem.ciphertext).split("").map(c => c.charCodeAt(0))
          );
          
          const decryptedPrivateKey = await crypto.subtle.decrypt(
            { name: "AES-GCM", iv: ivBytes },
            aesKey,
            ciphertextBytes
          );
          
          const privateKeyBase64 = btoa(
            String.fromCharCode(...new Uint8Array(decryptedPrivateKey))
          );
          
          // 解密 Dilithium 签名私钥(如果存在)
          let sigPrivateKeyBase64 = null;
          if (keyData.sig && keyData.sig.ciphertext) {
            try {
              const sigIvBytes = new Uint8Array(
                atob(keyData.sig.iv).split("").map(c => c.charCodeAt(0))
              );
              const sigCiphertextBytes = new Uint8Array(
                atob(keyData.sig.ciphertext).split("").map(c => c.charCodeAt(0))
              );
              
              const decryptedSigPrivateKey = await crypto.subtle.decrypt(
                { name: "AES-GCM", iv: sigIvBytes },
                aesKey,
                sigCiphertextBytes
              );
              
              sigPrivateKeyBase64 = btoa(
                String.fromCharCode(...new Uint8Array(decryptedSigPrivateKey))
              );
            } catch (sigDecryptError) {
              console.warn("解密签名私钥失败:", sigDecryptError);
            }
          }
          
          // 构建完整的密钥对象
          const decryptedKeyData = {
            kem: {
              algorithm: keyData.kem.algorithm,
              publicKey: keyData.kem.publicKey,
              privateKey: privateKeyBase64,
              generatedAt: keyData.kem.generatedAt,
            },
            sig: keyData.sig ? {
              algorithm: keyData.sig.algorithm,
              publicKey: keyData.sig.publicKey,
              privateKey: sigPrivateKeyBase64,
              generatedAt: keyData.sig.generatedAt,
            } : null,
          };
          
          importedPrivateKey.value = new Uint8Array(decryptedPrivateKey);
          userStore.keyPair = decryptedKeyData;
          
          // 💾 保存到 localStorage
          try {
            localStorage.setItem("keyPair", JSON.stringify(decryptedKeyData));
          } catch (storageError) {
            console.warn("保存私钥到本地存储失败:", storageError);
          }
          
          showAlertMessage("✅ 私钥已成功导入并保存!您现在可以解密好友分享的文件了。", "success");
          
          // 延迟3秒后关闭弹窗
          setTimeout(() => {
            showImportKeyModal.value = false;
          }, 3000);
        } catch (decryptError) {
          console.error("解密密钥失败:", decryptError);
          showAlertMessage("密码错误或密钥文件损坏", "error");
        }
      } else if (keyData.kem && keyData.kem.privateKey) {
        // 这是未加密的密钥文件(旧格式或手动导出的)
        const privateKeyBytes = new Uint8Array(
          atob(keyData.kem.privateKey).split("").map(c => c.charCodeAt(0))
        );

        importedPrivateKey.value = privateKeyBytes;
        userStore.keyPair = keyData;
        
        showAlertMessage("私钥导入成功", "success");
        showImportKeyModal.value = false;
      } else {
        showAlertMessage("无效的密钥文件格式", "error");
        console.error("密钥文件格式错误:", keyData);
      }
    } catch (error) {
      console.error("导入私钥失败:", error);
      showAlertMessage("导入私钥失败: " + error.message, "error");
    }
  };
  reader.readAsText(file);
};

// 解密并下载文件
const decryptAndDownload = async (sharedFile) => {
  console.log("==================== 开始解密好友分享的文件 ====================");
  console.log("📂 文件信息:", {
    fileName: sharedFile.fileName,
    shareId: sharedFile.shareId,
    fromUser: sharedFile.fromUsername,
  });
  
  if (!userStore.keyPair || !userStore.keyPair.kem || !userStore.keyPair.kem.privateKey) {
    console.error("❌ 私钥不存在!");
    console.log("当前 userStore.keyPair:", userStore.keyPair);
    showAlertMessage("请先导入您的 Kyber 私钥", "warning");
    showImportKeyModal.value = true;
    return;
  }

  console.log("✅ 私钥存在,长度:", userStore.keyPair.kem.privateKey.length);
  
  // 🔍 检查密钥信息
  decryptingFileId.value = sharedFile.shareId;
  
  try {
    // 1. 使用 Kyber 私钥解密 AES 会话密钥
    showAlertMessage("正在使用您的私钥解密会话密钥...", "info");
    
    // decryptSessionKeyWithKyber 期望的参数都是 Base64 字符串
    const sessionKey = await decryptSessionKeyWithKyber(
      sharedFile.encryptedSessionKey,        // Base64 字符串
      userStore.keyPair.kem.privateKey       // Base64 字符串
    );

    if (!sessionKey) {
      console.error("解密会话密钥失败");
      showAlertMessage("解密会话密钥失败", "error");
      return;
    }

    // 2. 下载加密文件
    showAlertMessage("正在下载加密文件...", "info");
    
    const downloadResponse = await fetch(
      `http://localhost:3000/api/files/${sharedFile.fileId}/download`,
      {
        headers: {
          Authorization: `Bearer ${localStorage.getItem("authToken")}`,
        },
      }
    );

    if (!downloadResponse.ok) {
      throw new Error(`下载失败: ${downloadResponse.statusText}`);
    }

    const encryptedBlob = await downloadResponse.blob();
    const encryptedArrayBuffer = await encryptedBlob.arrayBuffer();
    const encryptedData = new Uint8Array(encryptedArrayBuffer);

    // 3. 使用 AES 解密文件内容
    showAlertMessage("正在解密文件内容...", "info");
    
    const ivBytes = new Uint8Array(
      atob(sharedFile.iv).split("").map(c => c.charCodeAt(0))
    );

    const cryptoKey = await crypto.subtle.importKey(
      "raw",
      sessionKey,
      { name: "AES-GCM" },
      false,
      ["decrypt"]
    );

    const decryptedData = await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: ivBytes,
      },
      cryptoKey,
      encryptedData
    );

    // 4. 触发下载
    const blob = new Blob([decryptedData], { type: "application/octet-stream" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = sharedFile.fileName || `decrypted_${sharedFile.fileId}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    showAlertMessage("文件解密下载成功!", "success");
  } catch (error) {
    console.error("解密下载失败:", error);
    showAlertMessage(`解密失败: ${error.message}`, "error");
  } finally {
    decryptingFileId.value = null;
  }
};

// 删除分享记录
const deleteShare = async (shareId) => {
  if (!confirm("确定要删除这个分享记录吗?")) {
    return;
  }

  deletingShareId.value = shareId;
  
  try {
    const response = await fetch(
      `http://localhost:3000/api/shares/${shareId}`,
      {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${localStorage.getItem("authToken")}`,
        },
      }
    );

    if (!response.ok) {
      throw new Error(`删除失败: ${response.statusText}`);
    }

    const result = await response.json();
    
    if (result.success) {
      showAlertMessage("分享记录已删除", "success");
      // 从列表中移除
      sharedFiles.value = sharedFiles.value.filter(f => f.shareId !== shareId);
    } else {
      showAlertMessage(result.message || "删除失败", "error");
    }
  } catch (error) {
    console.error("删除分享记录失败:", error);
    showAlertMessage(`删除失败: ${error.message}`, "error");
  } finally {
    deletingShareId.value = null;
  }
};

// 格式化时间
const formatTime = (timestamp) => {
  const date = new Date(timestamp);
  const now = new Date();
  const diffMs = now - date;
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return "刚刚";
  if (diffMins < 60) return `${diffMins} 分钟前`;
  if (diffHours < 24) return `${diffHours} 小时前`;
  if (diffDays < 7) return `${diffDays} 天前`;
  
  return date.toLocaleDateString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
};

onMounted(() => {
  if (!userStore.isAuthenticated) {
    router.push("/auth/signin-up");
    return;
  }
  loadSharedFiles();
});
</script>

<template>
  <div class="container py-5">
    <div class="row">
      <div class="col-12">
        <div class="d-flex justify-content-between align-items-center mb-4">
          <div>
            <h2 class="mb-0">
              好友分享的文件
              <MaterialBadge
                v-if="unreadCount > 0"
                color="danger"
                variant="gradient"
                size="sm"
                class="ms-2"
              >
                {{ unreadCount }}
              </MaterialBadge>
            </h2>
            <p class="text-muted">查看好友分享给您的加密文件</p>
          </div>
          <div>
            <MaterialButton
              color="info"
              variant="gradient"
              size="sm"
              class="me-2"
              @click="showImportKeyModal = true"
            >
              <i class="fas fa-key me-2"></i>
              导入私钥
            </MaterialButton>
            <MaterialButton
              color="primary"
              variant="gradient"
              size="sm"
              @click="loadSharedFiles"
              :disabled="isLoadingFiles"
            >
              <i class="fas fa-sync-alt me-2" :class="{ 'fa-spin': isLoadingFiles }"></i>
              刷新列表
            </MaterialButton>
          </div>
        </div>

        <!-- 提示信息 -->
        <MaterialAlert
          v-if="showAlert"
          :color="alertType === 'success' ? 'success' : alertType === 'error' ? 'danger' : 'info'"
          dismissible
        >
          {{ alertMessage }}
        </MaterialAlert>

        <!-- 文件列表 -->
        <div v-if="isLoadingFiles" class="text-center py-5">
          <div class="spinner-border text-primary" role="status">
            <span class="visually-hidden">加载中...</span>
          </div>
          <p class="text-muted mt-3">正在加载分享文件...</p>
        </div>

        <div v-else-if="sharedFiles.length === 0" class="text-center py-5">
          <i class="fas fa-inbox fa-3x text-muted mb-3"></i>
          <p class="text-muted">暂无好友分享的文件</p>
        </div>

        <div v-else class="card">
          <div class="table-responsive">
            <table class="table align-items-center mb-0">
              <thead>
                <tr>
                  <th class="text-uppercase text-secondary text-xxs font-weight-bolder opacity-7">
                    文件信息
                  </th>
                  <th class="text-uppercase text-secondary text-xxs font-weight-bolder opacity-7 ps-2">
                    分享者
                  </th>
                  <th class="text-uppercase text-secondary text-xxs font-weight-bolder opacity-7 ps-2">
                    分享时间
                  </th>
                  <th class="text-uppercase text-secondary text-xxs font-weight-bolder opacity-7 ps-2">
                    状态
                  </th>
                  <th class="text-secondary opacity-7">操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="file in sharedFiles" :key="file.shareId">
                  <td>
                    <div class="d-flex px-2 py-1">
                      <div>
                        <i class="fas fa-file-alt fa-2x text-primary"></i>
                      </div>
                      <div class="d-flex flex-column justify-content-center ms-3">
                        <h6 class="mb-0 text-sm">
                          {{ file.fileName || file.fileId }}
                        </h6>
                        <p class="text-xs text-secondary mb-0">
                          {{ file.fileSize ? (file.fileSize / 1024).toFixed(2) + ' KB' : '未知大小' }}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div class="d-flex align-items-center">
                      <div class="avatar avatar-sm me-2 bg-gradient-primary">
                        <span class="text-white text-xs">
                          {{ file.senderName ? file.senderName.charAt(0).toUpperCase() : '?' }}
                        </span>
                      </div>
                      <span class="text-sm">{{ file.senderName || '未知用户' }}</span>
                    </div>
                  </td>
                  <td>
                    <p class="text-xs font-weight-bold mb-0">
                      {{ formatTime(file.sharedAt) }}
                    </p>
                  </td>
                  <td>
                    <MaterialBadge
                      :color="file.isRead ? 'success' : 'warning'"
                      variant="gradient"
                      size="sm"
                    >
                      {{ file.isRead ? '已读' : '新分享' }}
                    </MaterialBadge>
                  </td>
                  <td class="align-middle">
                    <MaterialButton
                      color="success"
                      variant="gradient"
                      size="sm"
                      class="me-2"
                      @click="decryptAndDownload(file)"
                      :disabled="decryptingFileId === file.shareId"
                    >
                      <i class="fas fa-lock-open me-1"></i>
                      {{ decryptingFileId === file.shareId ? '解密中...' : '解密下载' }}
                    </MaterialButton>
                    <MaterialButton
                      color="danger"
                      variant="gradient"
                      size="sm"
                      @click="deleteShare(file.shareId)"
                      :disabled="deletingShareId === file.shareId"
                    >
                      <i class="fas fa-trash me-1"></i>
                      {{ deletingShareId === file.shareId ? '删除中...' : '删除' }}
                    </MaterialButton>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  </div>

  <!-- 导入私钥模态框 -->
  <div v-if="showImportKeyModal" class="modal-backdrop" @click="showImportKeyModal = false">
    <div class="modal-content" @click.stop>
      <div class="modal-header">
        <h5 class="modal-title">导入 Kyber 私钥</h5>
        <button type="button" class="btn-close" @click="showImportKeyModal = false"></button>
      </div>
      <div class="modal-body">
        <div class="alert alert-info mb-3">
          <i class="fas fa-info-circle me-2"></i>
          <strong>如何导入私钥?</strong>
        </div>
        <ol class="text-muted mb-3">
          <li>前往 <strong>设置</strong> 页面</li>
          <li>点击 <strong>"导出密钥(加密)"</strong> 按钮</li>
          <li>设置一个密码(记住这个密码!)</li>
          <li>下载 <code>privatekeys-*.json</code> 文件</li>
          <li>在下方选择该文件并导入</li>
          <li>输入之前设置的密码即可解密</li>
        </ol>
        <p class="text-muted mb-3">
          <i class="fas fa-lock text-warning me-1"></i>
          系统会自动识别加密的密钥文件,并提示您输入密码。
        </p>
        <input
          type="file"
          accept=".json"
          class="form-control"
          @change="handleImportPrivateKey"
        />
      </div>
      <div class="modal-footer">
        <MaterialButton
          color="secondary"
          variant="outline"
          @click="showImportKeyModal = false"
        >
          取消
        </MaterialButton>
      </div>
    </div>
  </div>
</template>

<style scoped>
.modal-backdrop {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  justify-content: center;
  align-items: center;
  z-index: 1050;
}

.modal-content {
  background: white;
  border-radius: 12px;
  padding: 0;
  max-width: 500px;
  width: 90%;
  max-height: 90vh;
  overflow-y: auto;
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.2);
}

.modal-header {
  padding: 1.5rem;
  border-bottom: 1px solid #e9ecef;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.modal-title {
  margin: 0;
  font-weight: 600;
}

.btn-close {
  background: transparent;
  border: none;
  font-size: 1.5rem;
  cursor: pointer;
  opacity: 0.5;
}

.btn-close:hover {
  opacity: 1;
}

.modal-body {
  padding: 1.5rem;
}

.modal-body .alert {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: white;
  border: none;
  border-radius: 8px;
  padding: 1rem;
}

.modal-body ol {
  padding-left: 1.5rem;
  line-height: 1.8;
}

.modal-body ol li {
  margin-bottom: 0.5rem;
}

.modal-body code {
  background: #f8f9fa;
  color: #e83e8c;
  padding: 2px 6px;
  border-radius: 4px;
  font-size: 0.9em;
}

.modal-footer {
  padding: 1rem 1.5rem;
  border-top: 1px solid #e9ecef;
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
}

.table th {
  border-bottom: 1px solid #e9ecef;
}

.fa-spin {
  animation: fa-spin 1s infinite linear;
}

@keyframes fa-spin {
  0% {
    transform: rotate(0deg);
  }
  100% {
    transform: rotate(360deg);
  }
}
</style>
