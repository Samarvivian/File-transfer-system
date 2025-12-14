<script setup>
import { ref, computed, onMounted } from "vue";
import { useRouter } from "vue-router";
import { useUserStore } from "@/stores/user";
import { getFileList, mockGetFileList, downloadEncryptedFile, deleteFile } from "@/api/download";
import { decryptSessionKeyWithKyber, encryptSessionKeyWithKyber, signWithDilithium } from "@/utils/crypto";
import { shareFile } from "@/api/share";
import MaterialButton from "@/components/MaterialButton.vue";
import MaterialAlert from "@/components/MaterialAlert.vue";
import MaterialBadge from "@/components/MaterialBadge.vue";

const router = useRouter();
const userStore = useUserStore();

// 文件列表状态
const fileList = ref([]);
const isLoadingFiles = ref(false);
const alertMessage = ref("");
const alertType = ref("success");
// 改为使用真实 API（不再使用 mock）
const useMockAPI = ref(false);
// 下载状态
const downloadingFileId = ref(null);
const decryptingFileId = ref(null);
// 删除状态
const deletingFileId = ref(null);

// 分享文件相关状态
const showShareModal = ref(false);
const currentShareFile = ref(null);
const selectedFriendId = ref("");
const friendsList = ref([]);
const isLoadingFriends = ref(false);
const isSharingFile = ref(false);

// 计算属性
const hasFiles = computed(() => fileList.value.length > 0);

/**
 * 显示提示信息
 */
const showAlert = (message, type = 'success') => {
  alertMessage.value = message;
  alertType.value = type;
  setTimeout(() => {
    clearAlert();
  }, 5000);
};

/**
 * 清除提示信息
 */
const clearAlert = () => {
  alertMessage.value = '';
};

/**
 * 格式化文件大小
 */
const formatFileSize = (bytes) => {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
};

/**
 * 格式化日期
 */
const formatDate = (dateString) => {
  const date = new Date(dateString);
  return date.toLocaleString('zh-CN');
};

/**
 * 加载文件列表
 */
const loadFileList = async () => {
  if (!userStore.isAuthenticated) {
    showAlert('请先登录', 'error');
    router.push('/auth/signin-up');
    return;
  }

  isLoadingFiles.value = true;
  clearAlert();

  try {
    const getFilesFunction = useMockAPI.value ? mockGetFileList : getFileList;
    // 传递当前用户的 ID 给 API（用于后端过滤）
    const result = await getFilesFunction(userStore.currentUser?.userId);

    if (result.success) {
      // 兼容后端 uploads.json 的字段（id, originalName, size, createdAt, encryptedSessionKey, iv）
      const raw = result.data || [];
      const mapped = (raw || []).map(item => {
        // 支持多种字段命名（mock vs 实际）
        return {
          fileId: item.fileId || item.id || item.fileId,
          fileName: item.fileName || item.originalName || item.fileName || item.originalName,
          fileSize: item.fileSize || item.size || item.fileSize || item.size,
          uploadTime: item.uploadTime || item.createdAt || item.uploadTime || item.createdAt,
          encryptedSessionKey: item.encryptedSessionKey || item.encryptedSessionKey || null,
          iv: item.iv || item.iv || null,
          fileHash: item.fileHash || item.fileHash || null,
        };
      });
      fileList.value = mapped;
      if (fileList.value.length === 0) {
        showAlert('您还没有上传任何文件', 'info');
      }
    } else {
      showAlert(result.message || '加载文件列表失败', 'error');
      fileList.value = [];
    }
  } catch (error) {
    console.error('加载文件列表失败:', error);
    showAlert('加载文件列表失败，请重试', 'error');
    fileList.value = [];
  } finally {
    isLoadingFiles.value = false;
  }
};

/**
 * 跳转到上传页面
 */
const goToUpload = () => {
  router.push('/app/upload');
};

/**
 * 删除文件
 */
const handleDeleteFile = async (file) => {
  if (!confirm(`确定要删除文件"${file.fileName}"吗？此操作不可恢复！`)) {
    return;
  }

  deletingFileId.value = file.fileId;
  try {
    showAlert(`正在删除文件: ${file.fileName}...`, "info");
    const result = await deleteFile(file.fileId);

    if (result.success) {
      showAlert(`文件"${file.fileName}"已删除`, "success");
      // 重新加载文件列表
      await loadFileList();
    } else {
      showAlert(`删除失败: ${result.message || "未知错误"}`, "error");
    }
  } catch (error) {
    console.error("删除文件失败:", error);
    showAlert(`删除失败: ${error.message || "网络错误"}`, "error");
  } finally {
    deletingFileId.value = null;
  }
};

/**
 * 跳转到下载页面
 */
const goToDownload = () => {
  router.push('/app/download');
};

/**
 * 下载原始加密文件
 */
const downloadEncrypted = async (file) => {
  if (!file || !file.fileId) {
    showAlert("文件ID缺失", "error");
    return;
  }

  downloadingFileId.value = file.fileId;
  try {
    showAlert(`正在下载加密文件: ${file.fileName}...`, "info");
    const result = await downloadEncryptedFile(file.fileId, {
      onProgress: (loaded, total, progress) => {
        // 可在此更新进度条（本例简化处理）
      },
    });

    if (result.success && result.data && result.data.file) {
      // 下载文件
      const blob = result.data.file;
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `encrypted_${file.fileName}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      showAlert(`已下载加密文件: ${file.fileName}`, "success");
    } else {
      showAlert(`下载失败: ${result.message || "未知错误"}`, "error");
    }
  } catch (error) {
    console.error("下载加密文件失败:", error);
    showAlert(`下载失败: ${error.message || "网络错误"}`, "error");
  } finally {
    downloadingFileId.value = null;
  }
};

/**
 * 下载并解密文件
 */
const downloadAndDecrypt = async (file) => {
  if (!file || !file.fileId) {
    showAlert("文件ID缺失", "error");
    return;
  }

  // 检查是否有加密信息
  if (!file.encryptedSessionKey || !file.iv) {
    showAlert("文件未加密或缺失加密信息", "info");
    // 直接下载原始文件
    return downloadEncrypted(file);
  }

  decryptingFileId.value = file.fileId;
  try {
    showAlert(`正在下载并解密文件: ${file.fileName}...`, "info");
    const result = await downloadEncryptedFile(file.fileId);

    if (!result.success || !result.data || !result.data.file) {
      showAlert(`下载失败: ${result.message || "未知错误"}`, "error");
      return;
    }

    showAlert("文件已下载，正在解密...", "info");
    const encryptedBlob = result.data.file;
    const encryptedArrayBuffer = await encryptedBlob.arrayBuffer();
    const encryptedData = new Uint8Array(encryptedArrayBuffer);

    // 解码 IV
    const iv = Uint8Array.from(atob(file.iv), c => c.charCodeAt(0));

    // 解密会话密钥
    // 注意：自己上传的文件,会话密钥只是Base64编码,不是Kyber加密
    // 判断方法：如果 encryptedSessionKey 长度较短(32字节=43字符Base64),说明是直接编码的
    let sessionKey;
    const sessionKeyBytes = atob(file.encryptedSessionKey);
    
    if (sessionKeyBytes.length === 32) {
      // 这是直接Base64编码的会话密钥(自己上传的文件)
      console.log('📝 检测到直接编码的会话密钥,长度:', sessionKeyBytes.length);
      sessionKey = Uint8Array.from(sessionKeyBytes, c => c.charCodeAt(0));
    } else {
      // 这是Kyber加密的会话密钥(好友分享的文件,或新版本加密的)
      console.log('🔐 检测到Kyber加密的会话密钥,尝试解密...');
      
      // 检查私钥
      if (!userStore.keyPair || !userStore.keyPair.kem || !userStore.keyPair.kem.privateKey) {
        showAlert("未找到私钥，请先在设置中导入或生成密钥对", "error");
        return;
      }

      // ✅ 修复: decryptSessionKeyWithKyber 期望 Base64 字符串,不是 Uint8Array
      sessionKey = await decryptSessionKeyWithKyber(
        file.encryptedSessionKey,
        userStore.keyPair.kem.privateKey // 直接传递 Base64 字符串
      );

      if (!sessionKey) {
        showAlert("解密会话密钥失败，可能是密钥不匹配或数据已损坏", "error");
        return;
      }
    }

    // 使用 AES-GCM 解密文件
    console.log('🔓 正在使用AES解密文件...');
    const cryptoKey = await crypto.subtle.importKey(
      "raw",
      sessionKey,
      { name: "AES-GCM" },
      false,
      ["decrypt"]
    );

    // 分离密文和认证标签
    const ciphertext = encryptedData.slice(0, -16);
    const tag = encryptedData.slice(-16);
    
    // 合并密文和标签用于解密
    const dataToDecrypt = new Uint8Array(encryptedData.length);
    dataToDecrypt.set(ciphertext, 0);
    dataToDecrypt.set(tag, ciphertext.length);

    const decryptedData = await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: iv,
      },
      cryptoKey,
      dataToDecrypt
    );

    // 下载解密后的文件
    const decryptedBlob = new Blob([decryptedData], { type: "application/octet-stream" });
    const url = URL.createObjectURL(decryptedBlob);
    const link = document.createElement("a");
    link.href = url;
    link.download = file.fileName || "decrypted_file";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    
    showAlert(`已下载解密文件: ${file.fileName}`, "success");
  } catch (error) {
    console.error("下载或解密文件失败:", error);
    showAlert(`操作失败: ${error.message || "请稍后重试"}`, "error");
  } finally {
    decryptingFileId.value = null;
  }
};

/**
 * 打开分享文件弹窗
 */
const openShareModal = async (file) => {
  if (!file.encryptedSessionKey) {
    showAlert("此文件未加密，无法分享", "error");
    return;
  }

  currentShareFile.value = file;
  showShareModal.value = true;
  
  // 加载好友列表
  await loadFriendsList();
};

/**
 * 加载好友列表
 */
const loadFriendsList = async () => {
  isLoadingFriends.value = true;
  try {
    console.log('🔍 开始加载好友列表...');
    console.log('📋 当前用户ID:', userStore.userId);
    console.log('🌐 请求URL:', `http://localhost:3000/api/users/${userStore.userId}/friends`);
    
    const response = await fetch(`http://localhost:3000/api/users/${userStore.userId}/friends`);
    console.log('📡 响应状态:', response.status, response.statusText);
    
    const result = await response.json();
    
    console.log('\n=== 好友列表调试信息 ===');
    console.log('1. API完整响应:', JSON.stringify(result, null, 2));
    console.log('2. success字段:', result.success);
    console.log('3. results字段:', result.results);
    console.log('4. 好友总数:', result.results?.length || 0);
    
    if (result.success && result.results) {
      // 显示每个好友的详细密钥状态
      console.log('5. 好友详细信息:');
      result.results.forEach((f, index) => {
        console.log(`   [${index + 1}] ${f.username}:`, {
          userId: f.userId,
          email: f.email,
          'Kyber密钥': f.kemPublicKey ? `✓ 已生成 (${f.kemPublicKey.substring(0, 20)}...)` : '✗ 未生成',
          'Kyber密钥ID': f.kemPublicKeyId || '无',
          'Dilithium密钥': f.sigPublicKey ? `✓ 已生成` : '✗ 未生成',
          'Dilithium密钥ID': f.sigPublicKeyId || '无'
        });
      });
      
      // 只要有Kyber密钥即可（用于加密会话密钥）
      friendsList.value = result.results.filter(friend => {
        const hasKyber = Boolean(friend.kemPublicKey);
        if (!hasKyber) {
          console.log(`   ⚠️ 好友 ${friend.username} 被过滤:缺少Kyber密钥`);
        }
        return hasKyber;
      });
      
      console.log('6. 筛选后可分享的好友数:', friendsList.value.length);
      console.log('========================\n');
      
      if (friendsList.value.length === 0) {
        // 更详细的错误提示
        const friendsWithoutKyber = result.results.filter(f => !f.kemPublicKey);
        if (friendsWithoutKyber.length > 0) {
          const names = friendsWithoutKyber.map(f => f.username).join('、');
          showAlert(`您的好友 ${names} 还未生成Kyber-768密钥对，请提醒TA在"设置"页面生成密钥后再分享文件`, "warning");
        } else {
          showAlert("您还没有添加好友", "info");
        }
      }
    } else {
      console.error('❌ API返回失败或无results字段');
      showAlert("加载好友列表失败", "error");
      friendsList.value = [];
    }
  } catch (error) {
    console.error("❌ 加载好友列表异常:", error);
    showAlert("加载好友列表失败", "error");
    friendsList.value = [];
  } finally {
    isLoadingFriends.value = false;
  }
};

/**
 * 关闭分享弹窗
 */
const closeShareModal = () => {
  showShareModal.value = false;
  currentShareFile.value = null;
  selectedFriendId.value = "";
};

/**
 * 处理好友选择变化
 */
const handleFriendSelect = () => {
  console.log('✅ 已选择好友ID:', selectedFriendId.value);
  const friend = friendsList.value.find(f => f.userId === selectedFriendId.value);
  if (friend) {
    console.log('✅ 好友信息:', friend.username, friend.email);
  }
};

/**
 * 执行文件分享
 */
const executeShare = async () => {
  if (!selectedFriendId.value) {
    showAlert("请选择要分享的好友", "warning");
    return;
  }

  if (!currentShareFile.value) {
    showAlert("未选择文件", "error");
    return;
  }

  if (!userStore.keyPair || !userStore.keyPair.sig || !userStore.keyPair.sig.privateKey) {
    showAlert("未找到您的Dilithium-3私钥，请先生成密钥", "error");
    return;
  }

  isSharingFile.value = true;
  
  try {
    const file = currentShareFile.value;
    const friend = friendsList.value.find(f => f.userId === selectedFriendId.value);
    
    if (!friend) {
      showAlert("好友信息未找到", "error");
      return;
    }

    // 1. 解密AES会话密钥（使用自己的私钥）
    showAlert("正在准备分享...", "info");
    
    // 从encryptedSessionKey中提取Base64编码的会话密钥
    let sessionKeyBytes;
    try {
      // 如果是Base64编码的
      const base64SessionKey = file.encryptedSessionKey;
      const binaryString = atob(base64SessionKey);
      sessionKeyBytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        sessionKeyBytes[i] = binaryString.charCodeAt(i);
      }
    } catch (e) {
      showAlert("AES密钥格式错误", "error");
      isSharingFile.value = false;
      return;
    }

    // 2. 使用好友的Kyber公钥加密会话密钥
    showAlert("正在用好友的公钥加密密钥...", "info");
    
    console.log("==================== 分享文件加密信息 ====================");
    console.log("📤 当前用户:", userStore.currentUser?.username, userStore.currentUser?.email);
    console.log("👤 分享给好友:", friend.username, friend.email);
    console.log("📄 文件:", file.fileName);
    console.log("🔑 好友的公钥(Base64前50字符):", friend.kemPublicKey.substring(0, 50));
    console.log("🔑 好友公钥算法:", friend.kemAlgorithm);
    console.log("🔑 好友公钥完整长度:", friend.kemPublicKey.length);
    
    // 如果分享给自己,对比公钥是否一致
    if (friend.email === userStore.currentUser?.email) {
      const myPublicKey = userStore.keyPair?.kem?.publicKey;
      if (myPublicKey) {
        const isMatch = friend.kemPublicKey === myPublicKey;
        console.log("⚠️ 检测到分享给自己:");
        console.log("  - 我的当前公钥(前50字符):", myPublicKey.substring(0, 50));
        console.log("  - 好友列表中我的公钥(前50字符):", friend.kemPublicKey.substring(0, 50));
        console.log("  - 公钥是否匹配:", isMatch ? "✅ 匹配" : "❌ 不匹配(需要刷新好友列表!)");
        
        if (!isMatch) {
          console.warn("🚨 警告: 好友列表中的公钥和你当前的公钥不一致!");
          console.warn("🚨 可能原因: 你重新生成了密钥对,但好友列表缓存了旧公钥");
          console.warn("🚨 解决方案: 点击'刷新'按钮重新加载好友列表,或删除好友后重新添加");
        }
      }
    }
    console.log("=========================================================");
    
    const kemPublicKeyBytes = new Uint8Array(
      atob(friend.kemPublicKey).split("").map(c => c.charCodeAt(0))
    );
    
    console.log("🔑 好友公钥字节长度:", kemPublicKeyBytes.length);
    
    const encryptedForFriend = await encryptSessionKeyWithKyber(
      sessionKeyBytes,
      kemPublicKeyBytes
    );

    if (!encryptedForFriend || !encryptedForFriend.ciphertext) {
      showAlert("加密会话密钥失败", "error");
      isSharingFile.value = false;
      return;
    }

    // 3. 使用自己的Dilithium-3私钥签名
    showAlert("正在使用您的私钥签名...", "info");
    const messageToSign = new TextEncoder().encode(
      `${file.fileId}:${friend.userId}:${Date.now()}`
    );
    
    const signature = await signWithDilithium(
      messageToSign,
      userStore.keyPair.sig.privateKey
    );

    if (!signature) {
      showAlert("签名失败", "error");
      isSharingFile.value = false;
      return;
    }

    // 4. 发送分享请求到服务器
    showAlert("正在发送分享请求...", "info");
    
    console.log('📄 准备分享的文件对象:', file);
    console.log('👤 选择的好友对象:', friend);
    console.log('🔐 加密结果对象:', encryptedForFriend);
    console.log('🔐 密文类型:', typeof encryptedForFriend.ciphertext, encryptedForFriend.ciphertext);
    console.log('✍️ 签名类型:', typeof signature, signature);
    
    // 转换加密的会话密钥为 Base64
    let encryptedSessionKeyBase64 = '';
    try {
      if (typeof encryptedForFriend.ciphertext === 'string') {
        // 如果已经是字符串(Base64),直接使用
        encryptedSessionKeyBase64 = encryptedForFriend.ciphertext;
      } else if (encryptedForFriend.ciphertext instanceof Uint8Array) {
        // 如果是 Uint8Array,转换为 Base64
        encryptedSessionKeyBase64 = btoa(String.fromCharCode(...encryptedForFriend.ciphertext));
      } else {
        // 其他情况,尝试当作 ArrayBuffer
        encryptedSessionKeyBase64 = btoa(String.fromCharCode(...new Uint8Array(encryptedForFriend.ciphertext)));
      }
      console.log('✅ 加密密钥转换成功,长度:', encryptedSessionKeyBase64.length);
    } catch (error) {
      console.error('❌ 加密密钥转换失败:', error);
      showAlert("密钥编码失败", "error");
      isSharingFile.value = false;
      return;
    }
    
    // 转换签名为 Base64
    let signatureBase64 = '';
    try {
      if (signature instanceof Uint8Array) {
        signatureBase64 = btoa(String.fromCharCode(...signature));
      } else {
        signatureBase64 = btoa(String.fromCharCode(...new Uint8Array(signature)));
      }
      console.log('✅ 签名转换成功,长度:', signatureBase64.length);
    } catch (error) {
      console.error('❌ 签名转换失败:', error);
      showAlert("签名编码失败", "error");
      isSharingFile.value = false;
      return;
    }
    
    const shareData = {
      fileId: file.fileId || file.id,
      recipientId: friend.userId,
      encryptedSessionKey: encryptedSessionKeyBase64,
      iv: file.iv,
      signature: signatureBase64,
      sharedAt: new Date().toISOString()
    };
    
    console.log('📦 最终发送的分享数据:', shareData);

    const result = await shareFile(shareData);

    if (result.success) {
      showAlert(`文件已成功分享给 ${friend.username}`, "success");
      closeShareModal();
    } else {
      showAlert(`分享失败: ${result.message || "未知错误"}`, "error");
    }
  } catch (error) {
    console.error("分享文件失败:", error);
    showAlert(`分享失败: ${error.message || "网络错误"}`, "error");
  } finally {
    isSharingFile.value = false;
  }
};

onMounted(() => {
  if (!userStore.isAuthenticated) {
    router.push('/auth/signin-up');
    return;
  }
  loadFileList();
});
</script>

<template>
  <div class="my-files-container">
    <!-- 页面标题 -->
    <div class="page-header mb-4">
      <h2 class="mb-2">
        <i class="fas fa-folder me-2 text-primary"></i>
        我的文件
      </h2>
      <p class="text-muted">
        查看您上传的所有文件
      </p>
    </div>

    <!-- 提示信息 -->
    <MaterialAlert
      v-if="alertMessage"
      :color="alertType === 'success' ? 'success' : alertType === 'error' ? 'danger' : 'info'"
      dismissible
      class="mb-4"
    >
      {{ alertMessage }}
    </MaterialAlert>

    <!-- 操作栏 -->
    <div class="action-bar mb-4">
      <MaterialButton
        variant="gradient"
        color="success"
        size="md"
        @click="goToUpload"
      >
        <i class="fas fa-plus me-2"></i>
        上传新文件
      </MaterialButton>
      <MaterialButton
        variant="outline"
        color="info"
        size="md"
        @click="loadFileList"
        :disabled="isLoadingFiles"
      >
        <i class="fas fa-sync-alt me-2" :class="{ 'fa-spin': isLoadingFiles }"></i>
        刷新列表
      </MaterialButton>
    </div>

    <!-- 文件列表 -->
    <div v-if="isLoadingFiles" class="text-center py-5">
      <div class="spinner-border text-primary" role="status">
        <span class="visually-hidden">加载中...</span>
      </div>
      <p class="mt-3 text-muted">正在加载文件列表...</p>
    </div>

    <div v-else-if="!hasFiles" class="empty-state text-center py-5">
      <i class="fas fa-folder-open fa-4x text-muted mb-3"></i>
      <h5 class="text-muted mb-2">暂无文件</h5>
      <p class="text-muted mb-4">您还没有上传任何文件，快去上传吧！</p>
      <MaterialButton
        variant="gradient"
        color="success"
        size="lg"
        @click="goToUpload"
      >
        <i class="fas fa-upload me-2"></i>
        上传文件
      </MaterialButton>
    </div>

    <div v-else class="file-list">
      <div class="card shadow border-0">
        <div class="card-header bg-gradient-primary text-white">
          <h5 class="mb-0">
            <i class="fas fa-list me-2"></i>
            文件列表 ({{ fileList.length }})
          </h5>
        </div>
        <div class="card-body p-0">
          <div class="table-responsive">
            <table class="table table-hover mb-0">
              <thead>
                <tr>
                  <th>文件名</th>
                  <th>文件大小</th>
                  <th>上传时间</th>
                  <th>状态</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="file in fileList" :key="file.fileId">
                  <td>
                    <div class="d-flex align-items-center">
                      <i class="fas fa-file me-2 text-info"></i>
                      <span>{{ file.fileName }}</span>
                    </div>
                  </td>
                  <td>{{ formatFileSize(file.fileSize) }}</td>
                  <td>{{ formatDate(file.uploadTime) }}</td>
                  <td>
                    <MaterialBadge :color="file.encryptedSessionKey ? 'warning' : 'success'" variant="gradient" size="sm">
                      {{ file.encryptedSessionKey ? '已加密' : '已上传' }}
                    </MaterialBadge>
                  </td>
                  <td>
                    <div class="d-flex gap-2">
                      <MaterialButton
                        v-if="file.encryptedSessionKey"
                        variant="outline"
                        color="success"
                        size="sm"
                        :disabled="decryptingFileId === file.fileId"
                        @click="downloadAndDecrypt(file)"
                        title="下载并用私钥解密"
                      >
                        <i class="fas fa-unlock me-1"></i>
                        {{ decryptingFileId === file.fileId ? "解密中..." : "下载解密" }}
                      </MaterialButton>
                      <MaterialButton
                        v-if="file.encryptedSessionKey"
                        variant="outline"
                        color="primary"
                        size="sm"
                        @click="openShareModal(file)"
                        title="分享给好友"
                      >
                        <i class="fas fa-share-alt me-1"></i>
                        分享
                      </MaterialButton>
                      <MaterialButton
                        variant="outline"
                        color="danger"
                        size="sm"
                        :disabled="deletingFileId === file.fileId"
                        @click="handleDeleteFile(file)"
                        title="删除文件"
                      >
                        <i class="fas fa-trash me-1"></i>
                        {{ deletingFileId === file.fileId ? "删除中..." : "删除" }}
                      </MaterialButton>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  </div>

  <!-- 分享文件弹窗 -->
  <div v-if="showShareModal" class="share-modal-backdrop" @click="closeShareModal">
    <div class="share-modal" @click.stop>
      <div class="share-modal-header">
        <h4 class="mb-0">
          <i class="fas fa-share-alt me-2"></i>
          分享文件
        </h4>
        <button class="btn-close" @click="closeShareModal"></button>
      </div>
      
      <div class="share-modal-body">
        <div v-if="currentShareFile" class="alert alert-info mb-3">
          <div class="d-flex align-items-center">
            <i class="fas fa-file me-2"></i>
            <div>
              <strong>{{ currentShareFile.fileName }}</strong>
              <br>
              <small class="text-muted">{{ formatFileSize(currentShareFile.fileSize) }}</small>
            </div>
          </div>
        </div>

        <div class="mb-3">
          <h6 class="mb-3">
            <i class="fas fa-shield-alt me-2 text-primary"></i>
            加密流程说明
          </h6>
          <div class="encryption-steps">
            <div class="step-item">
              <div class="step-number">1</div>
              <div class="step-content">
                <strong>获取AES密钥</strong>
                <small class="text-muted d-block">从您的加密文件中提取AES会话密钥</small>
              </div>
            </div>
            <div class="step-item">
              <div class="step-number">2</div>
              <div class="step-content">
                <strong>用好友公钥加密</strong>
                <small class="text-muted d-block">使用好友的Kyber-768公钥加密AES密钥</small>
              </div>
            </div>
            <div class="step-item">
              <div class="step-number">3</div>
              <div class="step-content">
                <strong>用您的私钥签名</strong>
                <small class="text-muted d-block">使用您的Dilithium-3私钥对分享信息签名</small>
              </div>
            </div>
            <div class="step-item">
              <div class="step-number">4</div>
              <div class="step-content">
                <strong>发送给好友</strong>
                <small class="text-muted d-block">好友可用自己的私钥解密获得AES密钥</small>
              </div>
            </div>
          </div>
        </div>

        <div class="mb-3">
          <label class="form-label d-flex justify-content-between align-items-center">
            <span>
              <i class="fas fa-user-friends me-2"></i>
              <strong>选择好友</strong>
            </span>
            <button 
              type="button" 
              class="btn btn-sm btn-outline-primary" 
              @click="loadFriendsList"
              :disabled="isLoadingFriends"
              title="刷新好友列表以获取最新的公钥"
            >
              <i class="fas fa-sync-alt" :class="{ 'fa-spin': isLoadingFriends }"></i>
              刷新
            </button>
          </label>
          
          <div v-if="isLoadingFriends" class="text-center py-3">
            <div class="spinner-border spinner-border-sm text-primary" role="status">
              <span class="visually-hidden">加载中...</span>
            </div>
            <span class="ms-2 text-muted">加载好友列表...</span>
          </div>

          <select
            v-else-if="friendsList.length > 0"
            v-model="selectedFriendId"
            class="form-select"
            @change="handleFriendSelect"
          >
            <option value="">请选择要分享的好友</option>
            <option
              v-for="friend in friendsList"
              :key="friend.userId"
              :value="friend.userId"
            >
              {{ friend.username }} ({{ friend.email }})
            </option>
          </select>

          <div v-else class="alert alert-warning mb-0">
            <i class="fas fa-exclamation-triangle me-2"></i>
            您还没有添加好友，或好友未生成密钥对
          </div>
        </div>

        <div v-if="selectedFriendId" class="alert alert-success">
          <i class="fas fa-check-circle me-2"></i>
          分享后，好友将能使用自己的私钥解密此文件
          <br>
          <small class="text-muted">已选择好友ID: {{ selectedFriendId }}</small>
        </div>
        
        <!-- 调试信息 -->
        <div class="alert alert-info mb-0">
          <small>
            <strong>调试信息:</strong><br>
            好友列表数量: {{ friendsList.length }}<br>
            已选择好友ID: {{ selectedFriendId || '未选择' }}<br>
            按钮是否禁用: {{ !selectedFriendId || isSharingFile }}<br>
            是否正在分享: {{ isSharingFile }}
          </small>
        </div>
      </div>

      <div class="share-modal-footer">
        <MaterialButton
          variant="outline"
          color="secondary"
          @click="closeShareModal"
          :disabled="isSharingFile"
        >
          取消
        </MaterialButton>
        <MaterialButton
          variant="gradient"
          color="primary"
          @click="executeShare"
          :disabled="!selectedFriendId || isSharingFile"
        >
          <i v-if="isSharingFile" class="fas fa-spinner fa-spin me-2"></i>
          <i v-else class="fas fa-paper-plane me-2"></i>
          {{ isSharingFile ? "分享中..." : "确认分享" }}
        </MaterialButton>
      </div>
    </div>
  </div>
</template>

<style scoped>
.my-files-container {
  max-width: 1200px;
  margin: 0 auto;
}

.page-header {
  text-align: center;
}

.action-bar {
  display: flex;
  gap: 1rem;
  justify-content: center;
}

.empty-state {
  padding: 4rem 2rem;
}

.file-list {
  margin-top: 2rem;
}

.table th {
  background-color: #f8f9fa;
  font-weight: 600;
  border-bottom: 2px solid #dee2e6;
}

.table td {
  vertical-align: middle;
}

.bg-gradient-primary {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
}

/* 分享弹窗样式 */
.share-modal-backdrop {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.5);
  backdrop-filter: blur(4px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 9999;
  animation: fadeIn 0.3s ease-in-out;
}

.share-modal {
  background: white;
  border-radius: 16px;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
  max-width: 600px;
  width: 90%;
  max-height: 85vh;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  animation: slideUp 0.3s ease-out;
}

.share-modal-header {
  padding: 1.5rem;
  border-bottom: 1px solid #e9ecef;
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: white;
}

.share-modal-header h4 {
  color: white;
  margin: 0;
}

.share-modal-header .btn-close {
  filter: brightness(0) invert(1);
}

.share-modal-body {
  padding: 1.5rem;
  overflow-y: auto;
  flex: 1;
}

.share-modal-footer {
  padding: 1rem 1.5rem;
  border-top: 1px solid #e9ecef;
  display: flex;
  gap: 0.5rem;
  justify-content: flex-end;
  background-color: #f8f9fa;
}

/* 加密步骤样式 */
.encryption-steps {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.step-item {
  display: flex;
  gap: 1rem;
  align-items: flex-start;
  padding: 0.75rem;
  background: #f8f9fa;
  border-radius: 8px;
  border-left: 3px solid #667eea;
}

.step-number {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: white;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: bold;
  flex-shrink: 0;
}

.step-content {
  flex: 1;
}

.step-content strong {
  display: block;
  margin-bottom: 0.25rem;
  color: #495057;
}

@keyframes fadeIn {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

@keyframes slideUp {
  from {
    transform: translateY(30px);
    opacity: 0;
  }
  to {
    transform: translateY(0);
    opacity: 1;
  }
}
</style>
