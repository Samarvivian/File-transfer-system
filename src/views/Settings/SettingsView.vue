<script setup>
import { ref, computed, onMounted, nextTick } from 'vue';
import { useRouter } from 'vue-router';
import { useUserStore } from '@/stores/user';
import MaterialButton from '@/components/MaterialButton.vue';
import MaterialAlert from '@/components/MaterialAlert.vue';
import MaterialProgress from '@/components/MaterialProgress.vue';
import Cropper from 'cropperjs';
import 'cropperjs/dist/cropper.css';

const router = useRouter();
const userStore = useUserStore();

// 状态
const isGenerating = ref(false);
const generateProgress = ref(0);
const generateStep = ref('');
const alertMessage = ref('');
const alertType = ref('success'); // 'success' | 'error' | 'info'

// 用户信息编辑表单
const isEditingProfile = ref(false);
const profileForm = ref({
  username: '',
  email: '',
  password: '',
  confirmPassword: '',
  avatar: '',
});
const avatarInput = ref(null);
const isUpdatingProfile = ref(false);
// 裁剪相关
const showCropper = ref(false);
const cropImageSrc = ref('');
const cropper = ref(null);
const cropImageEl = ref(null);
let cropperInstance = null;
// 导出/导入私钥相关
const importInput = ref(null);
// 销毁密钥确认对话框
const showDestroyModal = ref(false);
const isDestroyingKeys = ref(false);
// 删除账户相关
const showDeleteAccountModal = ref(false);
const deleteAccountPassword = ref('');
const isDeletingAccount = ref(false);

// 计算属性
const hasSigKey = computed(() => {
  return userStore.keyPair && userStore.keyPair.sig && userStore.keyPair.sig.privateKey;
});

const hasKemKey = computed(() => {
  return userStore.keyPair && userStore.keyPair.kem && userStore.keyPair.kem.privateKey;
});

const publicKeyPreview = computed(() => {
  if (!userStore.publicKey) return '';
  const key = userStore.publicKey;
  if (key.length > 100) {
    return key.substring(0, 50) + '...' + key.substring(key.length - 50);
  }
  return key;
});

const sigPublicKeyPreview = computed(() => {
  if (!userStore.keyPair || !userStore.keyPair.sig) return '';
  const key = userStore.keyPair.sig.publicKey;
  if (!key) return '';
  if (key.length > 100) {
    return key.substring(0, 50) + '...' + key.substring(key.length - 50);
  }
  return key;
});

const kemPublicKeyPreview = computed(() => {
  if (!userStore.keyPair || !userStore.keyPair.kem) return '';
  const key = userStore.keyPair.kem.publicKey;
  if (!key) return '';
  if (key.length > 100) {
    return key.substring(0, 50) + '...' + key.substring(key.length - 50);
  }
  return key;
});

const algorithmDocLink = computed(() => {
  return 'https://pq-crystals.org/dilithium/';
});

const kemDocLink = computed(() => {
  return 'https://pq-crystals.org/kyber/';
});

onMounted(() => {
  // 检查是否已登录
  if (!userStore.isAuthenticated) {
    showAlert('请先登录', 'error');
    setTimeout(() => {
      router.push('/auth/signin-up');
    }, 2000);
  } else {
    // 初始化表单数据
    profileForm.value = {
      username: userStore.currentUser?.username || '',
      email: userStore.currentUser?.email || '',
      password: '',
      confirmPassword: '',
      avatar: userStore.currentUser?.avatar || '',
    };
  }
});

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
 * 生成密钥对
 */
const handleGenerateKeyPair = async () => {
  // 打开附加熵收集模态，用户可选择参与或直接生成
  showEntropyModal.value = true;
};

// ---- 附加熵收集 ----
const showEntropyModal = ref(false);
const entropyTargetBytes = 128; // 需要收集的熵字节数（目标）
const entropyBuffer = ref(new Uint8Array(entropyTargetBytes));
const entropyCount = ref(0);

const resetEntropy = () => {
  entropyBuffer.value = new Uint8Array(entropyTargetBytes);
  entropyCount.value = 0;
};

const addEntropyFromNumber = (num) => {
  // 将数字拆为4字节并 XOR 到缓冲区的当前位置
  const bytes = new Uint8Array(4);
  bytes[0] = num & 0xff;
  bytes[1] = (num >> 8) & 0xff;
  bytes[2] = (num >> 16) & 0xff;
  bytes[3] = (num >> 24) & 0xff;
  for (let i = 0; i < 4; i++) {
    const idx = (entropyCount.value + i) % entropyBuffer.value.length;
    entropyBuffer.value[idx] = entropyBuffer.value[idx] ^ bytes[i];
  }
  entropyCount.value = Math.min(entropyCount.value + 4, entropyTargetBytes);
};

const onEntropyMouseMove = (e) => {
  // 使用时间戳和坐标混合
  addEntropyFromNumber(Math.floor(e.timeStamp || Date.now()) ^ (e.clientX << 16) ^ e.clientY);
};

const onEntropyKey = (e) => {
  addEntropyFromNumber((e.keyCode || (e.key && e.key.charCodeAt(0))) ^ Math.floor(e.timeStamp || Date.now()));
};

const startGenerationWithEntropy = async (useEntropy = true) => {
  // 关闭模态并开始生成
  showEntropyModal.value = false;
  isGenerating.value = true;
  generateProgress.value = 0;
  generateStep.value = '';
  clearAlert();

  console.log("🚀 开始生成密钥对流程...");
  console.log("📊 当前用户:", userStore.currentUser);
  console.log("📊 useEntropy:", useEntropy, "entropyCount:", entropyCount.value);

  try {
    const onProgress = (step, progress) => {
      console.log(`📈 进度更新: ${step} - ${progress}%`);
      generateStep.value = step;
      generateProgress.value = progress;
    };

    const extra = useEntropy && entropyCount.value > 0 ? entropyBuffer.value.slice(0, entropyTargetBytes) : null;
    
    console.log("🔑 调用 userStore.generateKeyPair...");
    const result = await userStore.generateKeyPair(onProgress, extra);
    console.log("✅ generateKeyPair 完成:", result);

    if (result.success) {
      showAlert(result.message, 'success');
    } else {
      showAlert(result.message, 'error');
    }
  } catch (error) {
    console.error('🚨 生成密钥对失败:', error);
    console.error('🚨 错误堆栈:', error.stack);
    showAlert('生成密钥对失败: ' + error.message, 'error');
  } finally {
    isGenerating.value = false;
    generateProgress.value = 0;
    generateStep.value = '';
    resetEntropy();
    console.log("🏁 密钥生成流程结束");
  }
};

/**
 * 返回主页
 */
const goBack = () => {
  router.push('/app/upload');
};

/**
 * 开始编辑用户信息
 */
const startEditProfile = () => {
  isEditingProfile.value = true;
  profileForm.value = {
    username: userStore.currentUser?.username || '',
    email: userStore.currentUser?.email || '',
    password: '',
    confirmPassword: '',
    avatar: userStore.currentUser?.avatar || '',
  };
};

/**
 * 取消编辑
 */
const cancelEditProfile = () => {
  isEditingProfile.value = false;
  profileForm.value = {
    username: userStore.currentUser?.username || '',
    email: userStore.currentUser?.email || '',
    password: '',
    confirmPassword: '',
    avatar: userStore.currentUser?.avatar || '',
  };
};

/**
 * 处理头像上传
 */
const handleAvatarUpload = (event) => {
  const file = event.target.files[0];
  if (file) {
    if (!file.type.startsWith('image/')) {
      showAlert('请上传图片文件', 'error');
      return;
    }
    // 限制文件大小（2MB）
    if (file.size > 2 * 1024 * 1024) {
      showAlert('图片大小不能超过2MB', 'error');
      return;
    }
    // 读取并打开裁剪器，等待用户裁剪后再设置 avatar
    const reader = new FileReader();
    reader.onload = async (e) => {
      cropImageSrc.value = e.target.result;
      showCropper.value = true;
      // 初始化 cropper 在下次 DOM 更新后
      await nextTick();
      initCropper();
    };
    reader.readAsDataURL(file);
  }
};

const initCropper = () => {
  // 销毁已有实例
  if (cropperInstance) {
    try { cropperInstance.destroy(); } catch (e) { /* ignore */ }
    cropperInstance = null;
  }
  const imgEl = cropImageEl.value;
  if (!imgEl) return;
  cropperInstance = new Cropper(imgEl, {
    aspectRatio: 1,
    viewMode: 1,
    movable: true,
    zoomable: true,
    rotatable: false,
    scalable: false,
    background: false,
    responsive: true,
    autoCropArea: 0.8,
  });
};

const applyCrop = (width = 120, height = 120) => {
  if (!cropperInstance) return;
  try {
    const canvas = cropperInstance.getCroppedCanvas({ width, height, imageSmoothingQuality: 'high' });
    const dataUrl = canvas.toDataURL('image/png');
    profileForm.value.avatar = dataUrl;
    // 关闭并销毁
    showCropper.value = false;
    try { cropperInstance.destroy(); } catch (e) {}
    cropperInstance = null;
  } catch (err) {
    console.error('裁剪失败', err);
    showAlert('裁剪失败，请重试', 'error');
  }
};

const cancelCrop = () => {
  showCropper.value = false;
  if (cropperInstance) {
    try { cropperInstance.destroy(); } catch (e) {}
    cropperInstance = null;
  }
  // 清空 input
  if (avatarInput.value) avatarInput.value.value = '';
};

// ---- 私钥导出/导入 (SubtleCrypto + JSON 容器) ----
const uint8ToBase64 = (u8) => {
  const chunk = 8192;
  let binary = '';
  for (let i = 0; i < u8.length; i += chunk) {
    binary += String.fromCharCode.apply(null, u8.subarray(i, i + chunk));
  }
  return btoa(binary);
};

const base64ToUint8 = (b64) => {
  const binary = atob(b64);
  const len = binary.length;
  const u8 = new Uint8Array(len);
  for (let i = 0; i < len; i++) u8[i] = binary.charCodeAt(i);
  return u8;
};

const exportPrivateKeys = async () => {
  try {
    if (!hasSigKey.value && !hasKemKey.value) {
      showAlert("当前没有可导出的密钥", "error");
      return;
    }
    const password = prompt("请输入用于加密私钥的密码（至少8位）:");
    if (!password) return;
    if (password.length < 8) {
      showAlert("密码长度至少8位", "error");
      return;
    }
    const enc = new TextEncoder();
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const iterations = 200000;
    const baseKey = await crypto.subtle.importKey("raw", enc.encode(password), { name: "PBKDF2" }, false, ["deriveKey"]);
    const aesKey = await crypto.subtle.deriveKey(
      { name: "PBKDF2", salt: salt, iterations: iterations, hash: "SHA-256" },
      baseKey,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt"]
    );
    // 导出 Dilithium-3
    let sigOut = null;
    if (hasSigKey.value) {
      // ✅ 正确方法: 私钥已经是Base64字符串,需要先解码为字节再加密
      const sigPrivateKeyBytes = new Uint8Array(
        atob(userStore.keyPair.sig.privateKey).split("").map(c => c.charCodeAt(0))
      );
      const sigCipherBuf = await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, aesKey, sigPrivateKeyBytes);
      sigOut = {
        version: 1,
        type: "signature",
        algorithm: userStore.keyPair.sig.algorithm || "Dilithium-3",
        kdf: "PBKDF2",
        kdfParams: { salt: uint8ToBase64(salt), iterations: iterations, hash: "SHA-256" },
        cipher: "AES-GCM",
        iv: uint8ToBase64(iv),
        ciphertext: uint8ToBase64(new Uint8Array(sigCipherBuf)),
        publicKey: userStore.keyPair.sig.publicKey || null,
        generatedAt: userStore.keyPair.sig.generatedAt || new Date().toISOString(),
      };
    }
    // 导出 Kyber
    let kemOut = null;
    if (hasKemKey.value) {
      // ✅ 正确方法: 私钥已经是Base64字符串,需要先解码为字节再加密
      const kemPrivateKeyBytes = new Uint8Array(
        atob(userStore.keyPair.kem.privateKey).split("").map(c => c.charCodeAt(0))
      );
      const kemCipherBuf = await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, aesKey, kemPrivateKeyBytes);
      kemOut = {
        version: 1,
        type: "kem",
        algorithm: userStore.keyPair.kem.algorithm || "Kyber-768",
        kdf: "PBKDF2",
        kdfParams: { salt: uint8ToBase64(salt), iterations: iterations, hash: "SHA-256" },
        cipher: "AES-GCM",
        iv: uint8ToBase64(iv),
        ciphertext: uint8ToBase64(new Uint8Array(kemCipherBuf)),
        publicKey: userStore.keyPair.kem.publicKey || null,
        generatedAt: userStore.keyPair.kem.generatedAt || new Date().toISOString(),
      };
    }
    // 合并导出
    const out = {
      sig: sigOut,
      kem: kemOut,
    };
    const blob = new Blob([JSON.stringify(out, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `privatekeys-${(new Date()).toISOString()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showAlert("密钥已加密并开始下载，请妥善保存备份", "success");
  } catch (err) {
    console.error("导出密钥失败", err);
    showAlert("导出密钥失败，请检查控制台", "error");
  }
};

const handleImportFile = async (event) => {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  try {
    const text = await file.text();
    const data = JSON.parse(text);
    const password = prompt("请输入解密密钥的密码:");
    if (!password) return;
    const enc = new TextEncoder();
    // 导入 Dilithium-3
    let sigKey = null;
    if (data.sig && data.sig.ciphertext && data.sig.iv && data.sig.kdfParams && data.sig.kdfParams.salt) {
      const salt = base64ToUint8(data.sig.kdfParams.salt);
      const iterations = data.sig.kdfParams.iterations || 200000;
      const baseKey = await crypto.subtle.importKey(
        "raw",
        enc.encode(password),
        { name: "PBKDF2" },
        false,
        ["deriveKey"]
      );
      const aesKey = await crypto.subtle.deriveKey(
        { name: "PBKDF2", salt: salt, iterations: iterations, hash: "SHA-256" },
        baseKey,
        { name: "AES-GCM", length: 256 },
        false,
        ["decrypt"]
      );
      const iv = base64ToUint8(data.sig.iv);
      const cipher = base64ToUint8(data.sig.ciphertext);
      const plainBuf = await crypto.subtle.decrypt({ name: "AES-GCM", iv: iv }, aesKey, cipher.buffer);
      const dec = new TextDecoder();
      sigKey = {
        publicKey: data.sig.publicKey || null,
        privateKey: dec.decode(plainBuf),
        algorithm: data.sig.algorithm || "Dilithium-3",
        generatedAt: data.sig.generatedAt || new Date().toISOString(),
      };
    }
    // 导入 Kyber
    let kemKey = null;
    if (data.kem && data.kem.ciphertext && data.kem.iv && data.kem.kdfParams && data.kem.kdfParams.salt) {
      const salt = base64ToUint8(data.kem.kdfParams.salt);
      const iterations = data.kem.kdfParams.iterations || 200000;
      const baseKey = await crypto.subtle.importKey(
        "raw",
        enc.encode(password),
        { name: "PBKDF2" },
        false,
        ["deriveKey"]
      );
      const aesKey = await crypto.subtle.deriveKey(
        { name: "PBKDF2", salt: salt, iterations: iterations, hash: "SHA-256" },
        baseKey,
        { name: "AES-GCM", length: 256 },
        false,
        ["decrypt"]
      );
      const iv = base64ToUint8(data.kem.iv);
      const cipher = base64ToUint8(data.kem.ciphertext);
      const plainBuf = await crypto.subtle.decrypt({ name: "AES-GCM", iv: iv }, aesKey, cipher.buffer);
      const dec = new TextDecoder();
      kemKey = {
        publicKey: data.kem.publicKey || null,
        privateKey: dec.decode(plainBuf),
        algorithm: data.kem.algorithm || "Kyber-768",
        generatedAt: data.kem.generatedAt || new Date().toISOString(),
      };
    }
    // 保存到 store
    userStore.keyPair = {
      sig: sigKey,
      kem: kemKey,
    };
    
    // ✅ 同步到旧字段以保持兼容性
    if (kemKey) {
      userStore.privateKey = kemKey.privateKey;
      userStore.kemPublicKey = kemKey.publicKey;
      userStore.kemAlgorithm = kemKey.algorithm;
      console.log('✅ Kyber密钥已同步到userStore');
    }
    if (sigKey) {
      userStore.sigPrivateKey = sigKey.privateKey;
      userStore.sigPublicKey = sigKey.publicKey;
      userStore.sigAlgorithm = sigKey.algorithm;
      console.log('✅ Dilithium密钥已同步到userStore');
    }
    
    try {
      localStorage.setItem("keyPair", JSON.stringify(userStore.keyPair));
    } catch (e) {
      // ignore
    }
    showAlert("密钥导入成功，已保存在本地（未上传服务器）", "success");
  } catch (err) {
    console.error("导入密钥失败", err);
    showAlert("导入失败：密码错误或文件已损坏", "error");
  } finally {
    if (importInput.value) importInput.value.value = "";
  }
};

const triggerImportClick = () => {
  if (importInput.value) importInput.value.click();
};

/**
 * 移除头像
 */
const removeAvatar = () => {
  profileForm.value.avatar = '';
  if (avatarInput.value) {
    avatarInput.value.value = '';
  }
};

/**
 * 保存用户信息
 */
const saveProfile = async () => {
  // 验证表单
  if (!profileForm.value.username || !profileForm.value.email) {
    showAlert('用户名和邮箱不能为空', 'error');
    return;
  }

  // 验证邮箱格式
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(profileForm.value.email)) {
    showAlert('请输入有效的邮箱地址', 'error');
    return;
  }

  // 如果填写了密码，验证密码
  if (profileForm.value.password) {
    if (profileForm.value.password.length < 6) {
      showAlert('密码长度至少6位', 'error');
      return;
    }
    if (profileForm.value.password !== profileForm.value.confirmPassword) {
      showAlert('两次输入的密码不一致', 'error');
      return;
    }
  }

  isUpdatingProfile.value = true;
  clearAlert();

  try {
    const updateData = {
      username: profileForm.value.username,
      email: profileForm.value.email,
    };

    // 如果填写了密码，添加到更新数据中
    if (profileForm.value.password) {
      updateData.password = profileForm.value.password;
    }

    // 如果上传了头像，添加到更新数据中
    if (profileForm.value.avatar) {
      updateData.avatar = profileForm.value.avatar;
    }

    const result = await userStore.updateProfile(updateData);

    if (result.success) {
      showAlert(result.message, 'success');
      isEditingProfile.value = false;
      // 清空密码字段
      profileForm.value.password = '';
      profileForm.value.confirmPassword = '';
    } else {
      showAlert(result.message, 'error');
    }
  } catch (error) {
    console.error('更新用户信息失败:', error);
    showAlert('更新失败，请重试', 'error');
  } finally {
    isUpdatingProfile.value = false;
  }
};

/**
 * 确认销毁密钥
 */
const confirmDestroyKeys = () => {
  showDestroyModal.value = true;
};

/**
 * 登出账户
 */
const handleLogout = () => {
  if (confirm('确定要登出吗？')) {
    userStore.logout();
    showAlert('已登出', 'success');
    setTimeout(() => {
      router.push('/auth/signin-up');
    }, 1000);
  }
};

/**
 * 确认删除账户
 */
const confirmDeleteAccount = () => {
  showDeleteAccountModal.value = true;
  deleteAccountPassword.value = '';
};

/**
 * 删除账户
 */
const handleDeleteAccount = async () => {
  if (!deleteAccountPassword.value) {
    showAlert('请输入密码以确认删除账户', 'error');
    return;
  }

  if (!confirm('⚠️ 警告：删除账户后，您的所有数据将被永久删除且无法恢复！\n\n确定要继续吗？')) {
    return;
  }

  isDeletingAccount.value = true;
  clearAlert();

  try {
    const result = await userStore.deleteAccount(deleteAccountPassword.value);
    
    if (result.success) {
      showAlert(result.message, 'success');
      showDeleteAccountModal.value = false;
      
      // 延迟跳转到登录页
      setTimeout(() => {
        router.push('/auth/signin-up');
      }, 2000);
    } else {
      showAlert(result.message, 'error');
    }
  } catch (error) {
    console.error('删除账户失败:', error);
    showAlert('删除账户失败: ' + error.message, 'error');
  } finally {
    isDeletingAccount.value = false;
  }
};

/**
 * 取消删除账户
 */
const cancelDeleteAccount = () => {
  showDeleteAccountModal.value = false;
  deleteAccountPassword.value = '';
};

/**
 * 销毁密钥
 */
const destroyKeys = async () => {
  if (isDestroyingKeys.value) return;
  
  isDestroyingKeys.value = true;
  clearAlert();
  
  try {
    // 1. 清除本地存储的密钥
    userStore.clearKeyPair();
    
    // 2. 通知服务器删除公钥
    await userStore.deletePublicKeysFromServer();
    
    showAlert('密钥已销毁，公钥已从服务器删除', 'success');
    showDestroyModal.value = false;
  } catch (error) {
    console.error('销毁密钥失败:', error);
    showAlert('销毁密钥失败: ' + (error.message || '未知错误'), 'error');
  } finally {
    isDestroyingKeys.value = false;
  }
};

/**
 * 取消销毁密钥
 */
const cancelDestroyKeys = () => {
  showDestroyModal.value = false;
};
</script>

<template>
  <div class="container py-5">
    <div class="row justify-content-center">
      <div class="col-lg-8 col-md-10">
        <!-- 页面标题 -->
        <div class="text-center mb-5">
          <h2 class="mb-2">
            <i class="fas fa-cog me-2 text-primary"></i>
            设置
          </h2>
          <p class="lead text-muted">
            管理您的账户和密钥设置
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

        <!-- 用户信息卡片 -->
        <div class="card shadow-lg border-0 mb-4">
          <div class="card-header bg-gradient-primary text-white d-flex justify-content-between align-items-center">
            <h5 class="mb-0">
              <i class="fas fa-user me-2"></i>
              用户信息
            </h5>
            <button
              v-if="!isEditingProfile"
              class="btn btn-sm btn-light"
              @click="startEditProfile"
            >
              <i class="fas fa-edit me-1"></i>
              编辑
            </button>
            <div v-else>
              <button
                class="btn btn-sm btn-light me-2"
                @click="cancelEditProfile"
                :disabled="isUpdatingProfile"
              >
                <i class="fas fa-times me-1"></i>
                取消
              </button>
              <button
                class="btn btn-sm btn-success"
                @click="saveProfile"
                :disabled="isUpdatingProfile"
              >
                <i class="fas fa-save me-1"></i>
                保存
              </button>
            </div>
          </div>
          <div class="card-body p-4">
            <!-- 编辑模式 -->
            <div v-if="isEditingProfile">
              <!-- 头像上传 -->
              <div class="mb-4 text-center">
                <div class="avatar-preview mb-3">
                  <img
                    v-if="profileForm.avatar"
                    :src="profileForm.avatar"
                    alt="头像预览"
                    class="avatar-image"
                  />
                  <div v-else class="avatar-placeholder">
                    <i class="fas fa-user-circle"></i>
                  </div>
                </div>
                <div class="d-flex justify-content-center gap-2">
                  <label class="btn btn-sm btn-primary">
                    <input
                      ref="avatarInput"
                      type="file"
                      accept="image/*"
                      class="d-none"
                      @change="handleAvatarUpload"
                    />
                    <i class="fas fa-upload me-1"></i>
                    上传头像
                  </label>
                  <button
                    v-if="profileForm.avatar"
                    class="btn btn-sm btn-danger"
                    @click="removeAvatar"
                  >
                    <i class="fas fa-trash me-1"></i>
                    移除
                  </button>
                </div>
              </div>

              <!-- 裁剪模态 -->
              <div v-if="showCropper" class="cropper-modal">
                <div class="cropper-dialog">
                  <div class="cropper-body">
                    <img :src="cropImageSrc" ref="cropImageEl" alt="裁剪图片" style="max-width:100%; display:block;" />
                  </div>
                  <div class="cropper-footer d-flex justify-content-end gap-2 mt-3">
                    <button class="btn btn-sm btn-secondary" @click="cancelCrop">取消</button>
                    <button class="btn btn-sm btn-primary" @click="applyCrop(120,120)">裁剪并保存</button>
                  </div>
                </div>
              </div>

              <!-- 用户名 -->
              <div class="mb-3">
                <label class="form-label">
                  <i class="fas fa-user-circle me-2 text-info"></i>
                  用户名 <span class="text-danger">*</span>
                </label>
                <input
                  v-model="profileForm.username"
                  type="text"
                  class="form-control"
                  placeholder="请输入用户名"
                  :disabled="isUpdatingProfile"
                />
              </div>

              <!-- 邮箱 -->
              <div class="mb-3">
                <label class="form-label">
                  <i class="fas fa-envelope me-2 text-info"></i>
                  邮箱 <span class="text-danger">*</span>
                </label>
                <input
                  v-model="profileForm.email"
                  type="email"
                  class="form-control"
                  placeholder="请输入邮箱"
                  :disabled="isUpdatingProfile"
                />
              </div>

              <!-- 密码 -->
              <div class="mb-3">
                <label class="form-label">
                  <i class="fas fa-lock me-2 text-info"></i>
                  新密码（留空则不修改）
                </label>
                <input
                  v-model="profileForm.password"
                  type="password"
                  class="form-control"
                  placeholder="请输入新密码（至少6位）"
                  :disabled="isUpdatingProfile"
                />
              </div>

              <!-- 确认密码 -->
              <div class="mb-3">
                <label class="form-label">
                  <i class="fas fa-lock me-2 text-info"></i>
                  确认密码
                </label>
                <input
                  v-model="profileForm.confirmPassword"
                  type="password"
                  class="form-control"
                  placeholder="请再次输入新密码"
                  :disabled="isUpdatingProfile"
                />
              </div>

              <!-- 加载提示 -->
              <div v-if="isUpdatingProfile" class="text-center">
                <div class="spinner-border spinner-border-sm text-primary me-2" role="status">
                  <span class="visually-hidden">更新中...</span>
                </div>
                <span class="text-muted">正在更新用户信息...</span>
              </div>
            </div>

            <!-- 查看模式 -->
            <div v-else>
              <!-- 头像显示 -->
              <div class="text-center mb-4">
                <div class="avatar-preview">
                  <img
                    v-if="userStore.currentUser?.avatar"
                    :src="userStore.currentUser.avatar"
                    alt="用户头像"
                    class="avatar-image"
                  />
                  <div v-else class="avatar-placeholder">
                    <i class="fas fa-user-circle"></i>
                  </div>
                </div>
              </div>

              <ul class="list-unstyled mb-0">
                <li class="mb-3">
                  <strong>
                    <i class="fas fa-user-circle me-2 text-info"></i>
                    用户名：
                  </strong>
                  <span class="text-muted">{{ userStore.currentUser?.username || '未设置' }}</span>
                </li>
                <li class="mb-3">
                  <strong>
                    <i class="fas fa-envelope me-2 text-info"></i>
                    邮箱：
                  </strong>
                  <span class="text-muted">{{ userStore.currentUser?.email || '未设置' }}</span>
                </li>
                <li class="mb-0">
                  <strong>
                    <i class="fas fa-id-card me-2 text-info"></i>
                    用户ID：
                  </strong>
                  <code class="text-muted">{{ userStore.currentUser?.userId || '未设置' }}</code>
                </li>
              </ul>

              <!-- 账户操作按钮 -->
              <div class="mt-4 pt-3 border-top">
                <div class="d-flex gap-2 justify-content-end">
                  <button 
                    class="btn btn-outline-secondary btn-sm" 
                    @click="handleLogout"
                  >
                    <i class="fas fa-sign-out-alt me-1"></i>
                    登出
                  </button>
                  <button 
                    class="btn btn-outline-danger btn-sm" 
                    @click="confirmDeleteAccount"
                  >
                    <i class="fas fa-user-times me-1"></i>
                    删除账户
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- 密钥管理卡片 -->
        <div class="card shadow-lg border-0 mb-4">
          <div class="card-header bg-gradient-success text-white">
            <h5 class="mb-0">
              <i class="fas fa-key me-2"></i>
              密钥管理
            </h5>
          </div>
          <div class="card-body p-4">
            <!-- 密钥状态 -->
            <div class="mb-4">
              <!-- Dilithium-3 签名密钥状态 -->
              <div class="d-flex align-items-center justify-content-between mb-3 pb-3 border-bottom">
                <div>
                  <h6 class="mb-1">
                    <i class="fas fa-pen-fancy me-2" :class="hasSigKey ? 'text-success' : 'text-warning'"></i>
                    签名密钥（Dilithium-3）
                  </h6>
                  <p class="text-muted small mb-0">
                    {{ hasSigKey ? '已生成' : '未生成' }}
                  </p>
                </div>
                <span class="badge" :class="hasSigKey ? 'bg-success' : 'bg-warning'">
                  {{ hasSigKey ? '✓' : '✗' }}
                </span>
              </div>

              <!-- Kyber 密钥封装密钥状态 -->
              <div class="d-flex align-items-center justify-content-between mb-3 pb-3 border-bottom">
                <div>
                  <h6 class="mb-1">
                    <i class="fas fa-lock me-2" :class="hasKemKey ? 'text-success' : 'text-warning'"></i>
                    密钥封装密钥（Kyber-768）
                  </h6>
                  <p class="text-muted small mb-0">
                    {{ hasKemKey ? '已生成' : '未生成' }}
                  </p>
                </div>
                <span class="badge" :class="hasKemKey ? 'bg-success' : 'bg-warning'">
                  {{ hasKemKey ? '✓' : '✗' }}
                </span>
              </div>

              <!-- Dilithium-3 密钥信息 -->
              <div v-if="hasSigKey" class="mb-4 p-3 bg-light rounded">
                <div class="mb-2">
                  <strong class="text-muted small">
                    <i class="fas fa-key me-2"></i>
                    签名公钥预览：
                  </strong>
                  <div class="mt-2 p-2 bg-white rounded border">
                    <code class="text-muted small d-block" style="word-break: break-all; font-size: 0.75rem;">
                      {{ sigPublicKeyPreview || '（无效）' }}
                    </code>
                  </div>
                </div>
                <div class="small">
                  <a :href="algorithmDocLink" target="_blank" rel="noopener" class="doc-link">
                    Dilithium-3 文档
                  </a>
                </div>
              </div>

              <!-- Kyber 密钥信息 -->
              <div v-if="hasKemKey" class="mb-4 p-3 bg-light rounded">
                <div class="mb-2">
                  <strong class="text-muted small">
                    <i class="fas fa-key me-2"></i>
                    KEM 公钥预览：
                  </strong>
                  <div class="mt-2 p-2 bg-white rounded border">
                    <code class="text-muted small d-block" style="word-break: break-all; font-size: 0.75rem;">
                      {{ kemPublicKeyPreview || '（无效）' }}
                    </code>
                  </div>
                </div>
                <div class="small">
                  <a :href="kemDocLink" target="_blank" rel="noopener" class="doc-link">
                    Kyber-768 文档
                  </a>
                </div>
              </div>
            </div>

            <!-- 生成密钥按钮 -->
            <div class="text-center">
              <MaterialButton
                variant="gradient"
                :color="hasSigKey && hasKemKey ? 'warning' : 'success'"
                size="lg"
                :disabled="isGenerating"
                @click="handleGenerateKeyPair"
                class="mb-3"
              >
                <i class="fas fa-key me-2"></i>
                {{ hasSigKey && hasKemKey ? '重新生成密钥对' : '生成密钥对' }}
              </MaterialButton>
            </div>

            <!-- 导出/导入私钥 按钮 -->
            <div class="text-center mt-3">
              <button class="btn btn-outline-primary btn-sm me-2" @click="exportPrivateKeys" :disabled="!hasSigKey && !hasKemKey">
                <i class="fas fa-file-export me-1"></i>
                导出密钥（加密）
              </button>
              <button class="btn btn-outline-secondary btn-sm me-2" @click="triggerImportClick">
                <i class="fas fa-file-import me-1"></i>
                导入密钥
              </button>
              <button class="btn btn-outline-danger btn-sm" @click="confirmDestroyKeys" :disabled="!hasSigKey && !hasKemKey">
                <i class="fas fa-trash-alt me-1"></i>
                销毁密钥
              </button>
              <input ref="importInput" type="file" accept=".json,application/json" class="d-none" @change="handleImportFile" />
            </div>

            <!-- 透明度与备份建议 -->
            <div class="mt-4 p-3 bg-light rounded border">
              <h6 class="mb-1">密钥与隐私说明</h6>
              <p class="small text-muted mb-1">
                我们使用 <strong>Kyber-768</strong> 进行密钥封装和 <strong>Dilithium-3</strong> 进行数字签名。公钥会上传到服务器用于验证和分享，私钥只保存在您的本地并不会被上传。
              </p>
              <p class="small text-muted mb-0">
                建议：生成密钥后立即使用“导出私钥（加密）”下载并妥善备份（可保存在离线介质或密码管理器）。如果需要在新设备恢复，请使用“导入私钥”。
              </p>
            </div>

            <!-- 生成进度 -->
            <div v-if="isGenerating && generateStep" class="mt-4">
              <div class="d-flex justify-content-between mb-2">
                <span class="text-muted">
                  <i class="fas fa-spinner fa-spin me-2"></i>
                  {{ generateStep }}
                </span>
                <span class="text-muted">{{ generateProgress }}%</span>
              </div>
              <MaterialProgress 
                :value="generateProgress" 
                color="success" 
                variant="contained" 
              />
            </div>
          </div>
        </div>

        <!-- 说明信息 -->
        <div class="card shadow-sm border-0 mb-4">
          <div class="card-body">
            <h6 class="mb-3">
              <i class="fas fa-info-circle me-2 text-info"></i>
              关于密钥对
            </h6>
            <ul class="list-unstyled mb-0 small text-muted">
              <li class="mb-2">
                <i class="fas fa-check text-success me-2"></i>
                Kyber-768 是后量子密码学中的密钥封装机制（KEM），用于密钥协商和加密会话密钥
              </li>
              <li class="mb-2">
                <i class="fas fa-check text-success me-2"></i>
                Dilithium-3 是后量子密码学中的数字签名算法，用于文件签名和验证
              </li>
              <li class="mb-2">
                <i class="fas fa-check text-success me-2"></i>
                公钥将上传到服务器供他人加密使用，私钥仅保存在您的本地浏览器中
              </li>
              <li class="mb-2">
                <i class="fas fa-check text-success me-2"></i>
                私钥不会上传到服务器，请妥善保管
              </li>
              <li class="mb-0">
                <i class="fas fa-exclamation-triangle text-warning me-2"></i>
                重新生成密钥对将覆盖旧密钥对，请谨慎操作
              </li>
            </ul>
          </div>
        </div>

        <!-- 返回按钮 -->
        <div class="text-center">
          <MaterialButton
            variant="outline"
            color="secondary"
            size="lg"
            @click="goBack"
          >
            <i class="fas fa-arrow-left me-2"></i>
            返回
          </MaterialButton>
        </div>
      </div>
    </div>

    <!-- 附加熵收集模态 -->
    <div v-if="showEntropyModal" class="entropy-modal">
      <div class="entropy-dialog" tabindex="0" @mousemove="onEntropyMouseMove" @keydown="onEntropyKey">
        <h6>附加熵收集</h6>
        <p class="small text-muted">请在下方区域移动鼠标或敲击任意键以增加熵（可选）。收集越多熵，密钥将混入更多用户输入的随机性。</p>
        <div class="entropy-area border rounded p-3 mb-2" style="min-height:120px; background:#f8f9fa;">
          <p class="small text-muted">移动鼠标/按键以收集熵：已收集 {{ Math.round((entropyCount/ entropyTargetBytes) * 100) }}%</p>
        </div>
        <div class="d-flex justify-content-end gap-2">
          <button class="btn btn-sm btn-secondary" @click="(showEntropyModal=false, resetEntropy())">取消</button>
          <button class="btn btn-sm btn-outline-primary" @click="startGenerationWithEntropy(false)">直接生成（不使用附加熵）</button>
          <button class="btn btn-sm btn-primary" @click="startGenerationWithEntropy(true)" :disabled="entropyCount===0">生成（使用已收集熵）</button>
        </div>
      </div>
    </div>

    <!-- 销毁密钥确认对话框 -->
    <!-- 销毁密钥确认模态 -->
    <div v-if="showDestroyModal" class="modal-backdrop">
      <div class="modal-dialog">
        <div class="modal-content">
          <div class="modal-header bg-danger text-white">
            <h5 class="modal-title">
              <i class="fas fa-exclamation-triangle me-2"></i>
              确认销毁密钥
            </h5>
          </div>
          <div class="modal-body">
            <p class="mb-3">
              <strong>警告：</strong>此操作将永久销毁您的密钥对，包括：
            </p>
            <ul class="text-danger mb-3">
              <li>本地存储的私钥（Kyber-768 + Dilithium-3）</li>
              <li>服务器上的公钥</li>
            </ul>
            <p class="mb-3">
              <strong>销毁后的影响：</strong>
            </p>
            <ul class="text-muted">
              <li>您将无法解密之前上传的加密文件</li>
              <li>其他用户将无法查看您的公钥</li>
              <li>您需要重新生成密钥对才能使用加密功能</li>
            </ul>
            <p class="text-danger mb-0">
              <i class="fas fa-info-circle me-1"></i>
              建议在销毁前先导出密钥备份！
            </p>
          </div>
          <div class="modal-footer">
            <button 
              class="btn btn-secondary" 
              @click="cancelDestroyKeys"
              :disabled="isDestroyingKeys"
            >
              取消
            </button>
            <button 
              class="btn btn-danger" 
              @click="destroyKeys"
              :disabled="isDestroyingKeys"
            >
              <i v-if="isDestroyingKeys" class="fas fa-spinner fa-spin me-1"></i>
              <i v-else class="fas fa-trash-alt me-1"></i>
              {{ isDestroyingKeys ? '销毁中...' : '确认销毁' }}
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- 删除账户确认模态 -->
    <div v-if="showDeleteAccountModal" class="modal-backdrop">
      <div class="modal-dialog">
        <div class="modal-content">
          <div class="modal-header bg-danger text-white">
            <h5 class="modal-title">
              <i class="fas fa-exclamation-triangle me-2"></i>
              确认删除账户
            </h5>
          </div>
          <div class="modal-body">
            <div class="alert alert-danger">
              <i class="fas fa-skull-crossbones me-2"></i>
              <strong>严重警告：</strong>删除账户后，所有数据将被永久删除且无法恢复！
            </div>
            
            <p class="mb-3">
              <strong>将被删除的数据包括：</strong>
            </p>
            <ul class="text-danger mb-3">
              <li>您的账户信息（用户名、邮箱等）</li>
              <li>您上传的所有文件</li>
              <li>您的公钥和密钥对</li>
              <li>所有分享记录和好友关系</li>
            </ul>

            <div class="mb-3">
              <label for="deletePasswordInput" class="form-label">
                <strong>请输入您的密码以确认删除：</strong>
              </label>
              <input 
                id="deletePasswordInput"
                type="password" 
                class="form-control" 
                v-model="deleteAccountPassword"
                placeholder="输入密码"
                :disabled="isDeletingAccount"
              />
            </div>

            <p class="text-muted small mb-0">
              <i class="fas fa-info-circle me-1"></i>
              此操作不可撤销，请谨慎操作！
            </p>
          </div>
          <div class="modal-footer">
            <button 
              class="btn btn-secondary" 
              @click="cancelDeleteAccount"
              :disabled="isDeletingAccount"
            >
              取消
            </button>
            <button 
              class="btn btn-danger" 
              @click="handleDeleteAccount"
              :disabled="isDeletingAccount || !deleteAccountPassword"
            >
              <i v-if="isDeletingAccount" class="fas fa-spinner fa-spin me-1"></i>
              <i v-else class="fas fa-user-times me-1"></i>
              {{ isDeletingAccount ? '删除中...' : '确认删除账户' }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.card {
  border-radius: 1rem;
}

.bg-gradient-primary {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
}

.bg-gradient-success {
  background: linear-gradient(135deg, #66bb6a 0%, #43a047 100%);
}

/* 头像样式 */
.avatar-preview {
  display: inline-block;
  position: relative;
}

.avatar-image {
  width: 120px;
  height: 120px;
  border-radius: 50%;
  object-fit: cover;
  border: 4px solid #fff;
  box-shadow: 0 4px 8px rgba(0, 0, 0, 0.1);
}

.avatar-placeholder {
  width: 120px;
  height: 120px;
  border-radius: 50%;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  color: white;
  font-size: 60px;
  border: 4px solid #fff;
  box-shadow: 0 4px 8px rgba(0, 0, 0, 0.1);
}

/* 表单样式 */
.form-label {
  font-weight: 500;
  color: #333;
  margin-bottom: 0.5rem;
}

.form-control {
  border-radius: 0.5rem;
  border: 1px solid #dee2e6;
  padding: 0.75rem;
}

.form-control:focus {
  border-color: #667eea;
  box-shadow: 0 0 0 0.2rem rgba(102, 126, 234, 0.25);
}

/* 按钮样式 */
.btn {
  border-radius: 0.5rem;
  padding: 0.5rem 1rem;
  font-weight: 500;
  transition: all 0.3s ease;
}

.btn:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 8px rgba(0, 0, 0, 0.15);
}

.btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
  transform: none;
}

/* 裁剪模态样式 */
.cropper-modal {
  position: fixed;
  left: 0;
  top: 0;
  right: 0;
  bottom: 0;
  background: rgba(0,0,0,0.6);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1050;
}
.cropper-dialog {
  background: #fff;
  padding: 1rem;
  border-radius: 0.5rem;
  max-width: 90vw;
  max-height: 90vh;
  overflow: auto;
}
.cropper-body {
  max-width: 600px;
  max-height: 60vh;
  display: flex;
  align-items: center;
  justify-content: center;
}
.cropper-footer {
  align-items: center;
}

/* 熵收集模态样式 */
.entropy-modal {
  position: fixed;
  left: 0;
  top: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1060;
}
.entropy-dialog {
  background: #fff;
  padding: 1rem;
  border-radius: 0.5rem;
  width: 90%;
  max-width: 680px;
}
.entropy-area {
  cursor: crosshair;
}

.doc-link {
  display: inline-block;
  padding: 0.18rem 0.45rem;
  background: linear-gradient(90deg, #4f46e5 0%, #06b6d4 100%);
  color: #fff !important;
  border-radius: 0.35rem;
  font-weight: 600;
  text-decoration: none;
  box-shadow: 0 2px 8px rgba(79,70,229,0.18);
}
.doc-link:hover {
  transform: translateY(-1px);
  box-shadow: 0 6px 18px rgba(79,70,229,0.2);
}

/* 销毁密钥对话框样式 */
.modal-backdrop {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background: rgba(0, 0, 0, 0.6);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 2000;
  backdrop-filter: blur(4px);
}

.modal-dialog {
  width: 90%;
  max-width: 500px;
  animation: modalSlideIn 0.3s ease-out;
}

.modal-content {
  background: white;
  border-radius: 0.75rem;
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.3);
  overflow: hidden;
}

.modal-header {
  padding: 1.5rem;
  border-bottom: 1px solid rgba(255, 255, 255, 0.2);
}

.modal-title {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 600;
}

.modal-body {
  padding: 1.5rem;
}

.modal-footer {
  padding: 1rem 1.5rem;
  background: #f8f9fa;
  border-top: 1px solid #dee2e6;
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
}

@keyframes modalSlideIn {
  from {
    opacity: 0;
    transform: translateY(-30px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
</style>
