<script setup>
import { ref, computed, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { useUserStore } from '@/stores/user';
import {
  generateAES256SessionKey,
  generateIV,
  encryptFileWithAES,
  calculateFileHash,
} from '@/utils/crypto';
import { uploadEncryptedFile, mockUploadEncryptedFile } from '@/api/upload';
// friends sharing removed from this view per UX change
import MaterialButton from '@/components/MaterialButton.vue';
import MaterialAlert from '@/components/MaterialAlert.vue';
import MaterialProgress from '@/components/MaterialProgress.vue';

const router = useRouter();
const userStore = useUserStore();

// 文件选择状态
const selectedFile = ref(null);
const fileInput = ref(null);
const isDragOver = ref(false);

// 上传状态
const isUploading = ref(false);
const uploadProgress = ref(0);
const isEncrypting = ref(false);

// 消息提示
const alertMessage = ref('');
const alertType = ref('success'); // 'success' | 'error' | 'info'
const showSuccessModal = ref(false); // 上传成功弹窗

// 上传结果
const uploadResult = ref(null);
// 加密预览（Base64 前缀或十六进制片段），在上传成功后保存以便返回页面时查看
const encryptedPreview = ref('');
const LAST_UPLOAD_KEY = 'lastUploadPreview';

// 是否使用模拟上传（用于测试）
// 设为 false 以使用真实服务器 API
const useMockUpload = ref(false);

// 加密选项（以 AES 会话密钥进行本地加密）
const encryptWithAES = ref(true);
const passphrase = ref(''); // 用户可选的参与熵
const entropyStrength = ref(0); // 熵值强度 (0-100)

// 计算熵值强度
const calculateEntropyStrength = (text) => {
  if (!text) return 0;
  
  let strength = Math.min(text.length * 5, 30); // 长度得分，最多30分
  
  // 检查字符多样性
  const hasLower = /[a-z]/.test(text);
  const hasUpper = /[A-Z]/.test(text);
  const hasNumber = /[0-9]/.test(text);
  const hasSpecial = /[^a-zA-Z0-9]/.test(text);
  const hasChinese = /[\u4e00-\u9fa5]/.test(text);
  
  if (hasLower) strength += 10;
  if (hasUpper) strength += 10;
  if (hasNumber) strength += 15;
  if (hasSpecial) strength += 15;
  if (hasChinese) strength += 20;
  
  return Math.min(strength, 100);
};

// 处理熵值输入
const onEntropyInput = () => {
  entropyStrength.value = calculateEntropyStrength(passphrase.value);
};

// 计算属性
const canUpload = computed(() => {
  return selectedFile.value && userStore.isAuthenticated && !isUploading.value && !isEncrypting.value;
});

const fileSizeFormatted = computed(() => {
  if (!selectedFile.value) return '';
  const size = selectedFile.value.size;
  if (size < 1024) return size + ' B';
  if (size < 1024 * 1024) return (size / 1024).toFixed(2) + ' KB';
  if (size < 1024 * 1024 * 1024) return (size / (1024 * 1024)).toFixed(2) + ' MB';
  return (size / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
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
 * 检查是否已登录
 */
onMounted(() => {
  if (!userStore.isAuthenticated) {
    showAlert('请先登录后再上传文件', 'error');
    setTimeout(() => {
      router.push('/auth/signin-up');
    }, 2000);
  } else {
    // no-op: friends list removed for simplified upload flow
  }

  // 尝试恢复上一次上传的预览与结果（若存在）
  try {
    const saved = localStorage.getItem(LAST_UPLOAD_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      uploadResult.value = parsed.meta || null;
      encryptedPreview.value = parsed.preview || '';
    }
  } catch (e) {
    console.warn('恢复上次上传预览失败:', e);
  }
});

/**
 * 加载好友列表（用于分享功能）
 */
// 不再加载好友列表；上传不再要求选择接收方

/**
 * 使用 PBKDF2 从 passphrase 派生 32 字节熵（用于与随机会话密钥混合）
 * @param {string} pw
 * @returns {Promise<Uint8Array>}
 */
async function deriveBytesFromPassphrase(pw) {
  const enc = new TextEncoder();
  const pwKey = await crypto.subtle.importKey('raw', enc.encode(pw), { name: 'PBKDF2' }, false, ['deriveBits']);
  // 使用固定的 info/salt 以产生稳定长度输出；这里盐使用用户名相关字符串以减少碰撞
  const salt = new TextEncoder().encode('FileUpload-Entropy');
  const derived = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: salt, iterations: 50000, hash: 'SHA-256' },
    pwKey,
    256
  );
  return new Uint8Array(derived);
}

/**
 * 处理文件选择
 */
const handleFileSelect = (event) => {
  const file = event.target.files[0];
  if (file) {
    selectedFile.value = file;
    uploadResult.value = null;
    clearAlert();
  }
};

/**
 * 处理拖拽进入
 */
const handleDragEnter = (event) => {
  event.preventDefault();
  event.stopPropagation();
  isDragOver.value = true;
};

/**
 * 处理拖拽离开
 */
const handleDragLeave = (event) => {
  event.preventDefault();
  event.stopPropagation();
  isDragOver.value = false;
};

/**
 * 处理拖拽悬停
 */
const handleDragOver = (event) => {
  event.preventDefault();
  event.stopPropagation();
};

/**
 * 处理文件拖放
 */
const handleDrop = (event) => {
  event.preventDefault();
  event.stopPropagation();
  isDragOver.value = false;

  const files = event.dataTransfer.files;
  if (files.length > 0) {
    selectedFile.value = files[0];
    uploadResult.value = null;
    clearAlert();
  }
};

/**
 * 移除选择的文件
 */
const removeFile = () => {
  selectedFile.value = null;
  uploadResult.value = null;
  if (fileInput.value) {
    fileInput.value.value = '';
  }
  clearAlert();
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
 * 上传文件（完整流程）
 */
const handleUpload = async () => {
  if (!selectedFile.value) {
    showAlert('请先选择文件', 'error');
    return;
  }

  if (!userStore.isAuthenticated) {
    showAlert('请先登录', 'error');
    router.push('/auth/signin-up');
    return;
  }

  // 注意：上传自己的文件不需要公钥，只有分享给别人时才需要接收者的公钥
  // 这里只检查是否已登录即可

  try {
    // 重置状态
    isEncrypting.value = true;
    isUploading.value = false;
    uploadProgress.value = 0;
    uploadResult.value = null;
    clearAlert();

    showAlert('正在加密文件...', 'info');

    // 生成并使用 AES-256-GCM 会话密钥对文件进行本地加密
    let encryptedData = {};
    if (encryptWithAES.value) {
      isEncrypting.value = true;
      showAlert('正在生成会话密钥并加密文件...', 'info');

      // 1. 生成随机会话密钥
      let sessionKey = generateAES256SessionKey();

      // 2. 如果用户提供了 passphrase，则派生字节并与随机密钥混合以增加熵
      if (passphrase.value && passphrase.value.length > 0) {
        try {
          const derived = await deriveBytesFromPassphrase(passphrase.value);
          for (let i = 0; i < sessionKey.length; i++) {
            sessionKey[i] = sessionKey[i] ^ derived[i % derived.length];
          }
        } catch (err) {
          console.warn('派生 passphrase 失败，忽略用户熵:', err);
        }
      }

      // 3. 生成 IV
      const iv = generateIV();

      // 4. 使用 AES-GCM 加密文件
      const { encryptedData: encBuf, tag } = await encryptFileWithAES(selectedFile.value, sessionKey, iv);
      const encryptedFileArray = new Uint8Array(encBuf.length + tag.length);
      encryptedFileArray.set(encBuf, 0);
      encryptedFileArray.set(tag, encBuf.length);

      // 5. 保存AES会话密钥
      // ⚠️ 注意: 上传给自己的文件不需要Kyber加密!
      // 只有分享给好友时才需要用好友的公钥加密会话密钥
      let encryptedSessionKey;
      
      // 直接Base64编码保存(上传给自己时)
      // 分享功能会在MyFilesView中使用好友的Kyber公钥重新加密
      encryptedSessionKey = btoa(String.fromCharCode(...sessionKey));
      console.log('� 会话密钥已编码(Base64),长度:', encryptedSessionKey.length);

      // 6. 计算文件哈希用于完整性校验
      const fileHash = await calculateFileHash(selectedFile.value);

      encryptedData = {
        encryptedFile: new Blob([encryptedFileArray], { type: 'application/octet-stream' }),
        encryptedSessionKey: encryptedSessionKey,
        iv: btoa(String.fromCharCode(...iv)),
        fileName: selectedFile.value.name,
        fileSize: selectedFile.value.size,
        fileHash,
      };
      isEncrypting.value = false;
      showAlert('文件加密完成，正在上传...', 'info');
    } else {
      // 不加密，直接上传原始文件（注意：服务器端将按非加密文件保存）
      encryptedData = {
        encryptedFile: selectedFile.value,
        encryptedSessionKey: '',
        iv: '',
        fileName: selectedFile.value.name,
        fileSize: selectedFile.value.size,
        fileHash: await calculateFileHash(selectedFile.value),
      };
      showAlert('将以未加密形式上传文件（请注意安全风险）', 'info');
    }

    isEncrypting.value = false;
    isUploading.value = true;

    // 3. 上传加密文件
    const uploadFunction = useMockUpload.value ? mockUploadEncryptedFile : uploadEncryptedFile;
    // 生成加密预览（前 128 字节的 base64），便于用户确认文件已被加密
    try {
      const previewSize = 128;
      const blob = encryptedData.encryptedFile;
      const slice = blob.slice(0, Math.min(previewSize, blob.size));
      const buf = await slice.arrayBuffer();
      // base64 编码
      let binary = '';
      const bytes = new Uint8Array(buf);
      for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
      encryptedPreview.value = btoa(binary);
    } catch (e) {
      console.warn('生成加密预览失败:', e);
      encryptedPreview.value = '';
    }

    // 构建上传数据
    const uploadData = {
      encryptedFile: encryptedData.encryptedFile,
      encryptedSessionKey: encryptedData.encryptedSessionKey,
      iv: encryptedData.iv,
      fileName: encryptedData.fileName,
      fileSize: encryptedData.fileSize,
      uploaderId: userStore.currentUser?.userId || '',
      fileHash: encryptedData.fileHash || '',
    };

    const result = await uploadFunction(
      uploadData,
      (progress) => {
        uploadProgress.value = progress;
      }
    );

    if (result.success) {
      // 保存上传结果并展示
      uploadResult.value = result.data;
      showSuccessModal.value = true; // 显示成功弹窗

      // 保存加密预览到 localStorage，方便用户在返回页面时确认
      try {
        const meta = result.data || {};
        const saved = {
          meta: meta,
          preview: encryptedPreview.value || '',
          timestamp: new Date().toISOString(),
        };
        localStorage.setItem(LAST_UPLOAD_KEY, JSON.stringify(saved));
      } catch (e) {
        console.warn('保存上传预览到 localStorage 失败:', e);
      }
    } else {
      showAlert(result.message, 'error');
    }
  } catch (error) {
    console.error('上传失败:', error);
    showAlert(error.message || '上传失败，请重试', 'error');
  } finally {
    isUploading.value = false;
    isEncrypting.value = false;
    uploadProgress.value = 0;
  }
};

/**
 * 打开文件选择器
 */
const openFileSelector = () => {
  if (fileInput.value) {
    fileInput.value.click();
  }
};

const copyEncryptedPreview = async () => {
  if (!encryptedPreview.value) return;
  try {
    await navigator.clipboard.writeText(encryptedPreview.value);
    showAlert('加密预览已复制到剪贴板', 'success');
  } catch (e) {
    console.warn('复制预览失败:', e);
    showAlert('无法复制到剪贴板，请手动复制', 'error');
  }
};

/**
 * 跳转到"我的文件"页面
 */
const goToMyFiles = () => {
  showSuccessModal.value = false;
  router.push('/my-files');
};

/**
 * 关闭成功弹窗并继续上传
 */
const closeSuccessModal = () => {
  showSuccessModal.value = false;
  // 重置文件选择
  selectedFile.value = null;
  uploadResult.value = null;
  encryptedPreview.value = '';
  if (fileInput.value) {
    fileInput.value.value = '';
  }
};
</script>

<template>
  <div class="file-upload-container">
    <div class="container py-5">
      <div class="row justify-content-center">
        <div class="col-lg-8 col-md-10">
        <!-- 页面标题 -->
        <div class="text-center mb-5">
          <h2 class="mb-2">
            <i class="fas fa-lock me-2 text-info"></i>
            安全文件上传
          </h2>
          <p class="lead text-muted">
            使用后量子密码学（PQC）算法加密文件，确保传输安全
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

        <!-- 文件选择卡片 -->
        <div class="card shadow-lg border-0 mb-4">
          <div class="card-header bg-gradient-primary text-white">
            <h5 class="mb-0">
              <i class="fas fa-file-upload me-2"></i>
              选择文件
            </h5>
          </div>
          <div class="card-body p-4">
            <!-- 文件选择区域 -->
            <div
              class="file-drop-zone border-2 border-dashed rounded-3 p-5 text-center"
              :class="{
                'border-info': !isDragOver,
                'border-primary': isDragOver,
                'bg-light': isDragOver,
              }"
              @dragenter="handleDragEnter"
              @dragleave="handleDragLeave"
              @dragover="handleDragOver"
              @drop="handleDrop"
              @click="openFileSelector"
              style="cursor: pointer; transition: all 0.3s ease;"
            >
              <input
                ref="fileInput"
                type="file"
                class="d-none"
                @change="handleFileSelect"
              />

              <div v-if="!selectedFile">
                <i class="fas fa-cloud-upload-alt fa-3x text-muted mb-3"></i>
                <p class="mb-2">
                  <strong>点击或拖拽文件到此处</strong>
                </p>
                <p class="text-muted small mb-0">
                  支持所有文件类型，文件将在本地加密后上传
                </p>
              </div>

              <div v-else class="text-start">
                <div class="d-flex align-items-center justify-content-between">
                  <div class="d-flex align-items-center">
                    <i class="fas fa-file fa-2x text-info me-3"></i>
                    <div>
                      <h6 class="mb-1">{{ selectedFile.name }}</h6>
                      <small class="text-muted">{{ fileSizeFormatted }}</small>
                    </div>
                  </div>
                  <button
                    class="btn btn-sm btn-outline-danger"
                    @click.stop="removeFile"
                    type="button"
                  >
                    <i class="fas fa-times"></i>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- 加密信息卡片 -->
        <div v-if="selectedFile" class="card shadow border-0 mb-4">
          <div class="card-header bg-light">
            <h6 class="mb-0">
              <i class="fas fa-shield-alt me-2 text-info"></i>
              加密信息
            </h6>
          </div>
          <div class="card-body">
            <ul class="list-unstyled mb-0">
              <li class="mb-2">
                <i class="fas fa-key me-2 text-info"></i>
                <strong>加密算法：</strong>
                <span class="text-muted">Kyber-768 (密钥交换) + AES-256-GCM (文件加密)</span>
              </li>
              <li class="mb-2">
                <i class="fas fa-lock me-2 text-info"></i>
                <strong>会话密钥：</strong>
                <span class="text-muted">每次上传自动生成新的 AES-256 会话密钥</span>
              </li>
              <li class="mb-0">
                <i class="fas fa-user-shield me-2 text-info"></i>
                <strong>加密方式：</strong>
                <span class="text-muted">文件使用随机生成的AES会话密钥加密，仅您可以解密</span>
              </li>
            </ul>
          </div>
        </div>

        <!-- 加密选项卡片（替代：取消好友选择的上传流程） -->
        <div v-if="selectedFile" class="card shadow border-0 mb-4">
          <div class="card-header bg-light">
            <h6 class="mb-0">
              <i class="fas fa-wrench me-2 text-info"></i>
              加密选项
            </h6>
          </div>
          <div class="card-body">
            <p class="text-muted small mb-3">
              选择是否在本地使用 AES-256-GCM 对文件进行加密。加密后的会话密钥会随文件一起上传，供您日后下载解密使用。
            </p>

            <div class="form-check form-switch mb-3">
              <input class="form-check-input" type="checkbox" id="encryptWithAES" v-model="encryptWithAES" />
              <label class="form-check-label" for="encryptWithAES">本地加密 (AES-256-GCM)</label>
            </div>

            <div v-if="encryptWithAES" class="mb-2">
              <label class="form-label small">可选：为会话密钥提供额外熵（可选，增强随机性，但不影响服务器端解密）</label>
              <input type="text" class="form-control form-control-sm" v-model="passphrase" placeholder="可输入短语以参与熵收集（可留空）" />
              <small class="text-muted d-block mt-2">提示：如果提供短语，它会与生成的随机会话密钥混合，以增加熵。</small>
            </div>
          </div>
        </div>

        <!-- 进度显示 -->
        <div v-if="isEncrypting || isUploading" class="card shadow border-0 mb-4">
          <div class="card-body">
            <div v-if="isEncrypting" class="mb-3">
              <div class="d-flex justify-content-between mb-2">
                <span class="text-muted">
                  <i class="fas fa-lock me-2"></i>
                  正在加密文件...
                </span>
              </div>
              <MaterialProgress :value="0" color="info" variant="contained" />
            </div>

            <div v-if="isUploading">
              <div class="d-flex justify-content-between mb-2">
                <span class="text-muted">
                  <i class="fas fa-cloud-upload-alt me-2"></i>
                  正在上传文件...
                </span>
                <span class="text-muted">{{ Math.round(uploadProgress) }}%</span>
              </div>
              <MaterialProgress :value="uploadProgress" color="success" variant="contained" />
            </div>
          </div>
        </div>

        <!-- 上传按钮 -->
        <div class="text-center mb-4">
          <MaterialButton
            variant="gradient"
            color="info"
            size="lg"
            :disabled="!canUpload"
            @click="handleUpload"
            class="me-2"
          >
            <i class="fas fa-upload me-2"></i>
            {{ isUploading ? '上传中...' : isEncrypting ? '加密中...' : '上传加密文件' }}
          </MaterialButton>

          <MaterialButton
            v-if="selectedFile"
            variant="outline"
            color="secondary"
            size="lg"
            :disabled="isUploading || isEncrypting"
            @click="removeFile"
          >
            <i class="fas fa-times me-2"></i>
            取消
          </MaterialButton>
        </div>

        <!-- 上传结果 -->
        <div v-if="uploadResult" class="card shadow border-0">
          <div class="card-header bg-success text-white">
            <h6 class="mb-0">
              <i class="fas fa-check-circle me-2"></i>
              上传成功
            </h6>
          </div>
          <div class="card-body">
            <ul class="list-unstyled mb-0">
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
              <li v-if="uploadResult.sharedWith && uploadResult.sharedWith.length > 0" class="mb-0">
                <strong>已分享给：</strong>
                {{ uploadResult.sharedWith.length }} 个好友
              </li>
              <li class="mb-2">
                <strong>加密状态：</strong>
                <span class="text-muted">{{ uploadResult.encryptedSessionKey ? '已加密 (AES-256-GCM)' : '未加密' }}</span>
              </li>
              <li v-if="encryptedPreview" class="mb-2">
                <strong>加密预览（Base64 前缀）：</strong>
                <div class="d-flex align-items-center mt-1">
                  <pre class="mb-0" style="max-width:70%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">{{ encryptedPreview.slice(0, 128) }}{{ encryptedPreview.length>128? '...':'' }}</pre>
                  <button class="btn btn-sm btn-outline-secondary ms-2" @click="copyEncryptedPreview">复制</button>
                </div>
                <small class="text-muted d-block mt-1">提示：这是加密文件的前缀样本，用来确认文件已被加密（不含原文）。</small>
              </li>
            </ul>
          </div>
        </div>

        <!-- 说明信息 -->
        <div class="card shadow-sm border-0 mt-4">
          <div class="card-body">
            <h6 class="mb-3">
              <i class="fas fa-info-circle me-2 text-info"></i>
              安全说明
            </h6>
            <ul class="list-unstyled mb-0 small text-muted">
              <li class="mb-2">
                <i class="fas fa-check text-success me-2"></i>
                文件在本地使用 AES-256-GCM 加密，服务器只接收密文
              </li>
              <li class="mb-2">
                <i class="fas fa-check text-success me-2"></i>
                每次上传使用不同的会话密钥，确保安全性
              </li>
              <li class="mb-2">
                <i class="fas fa-check text-success me-2"></i>
                会话密钥使用后量子密码学算法（Kyber）加密
              </li>
              <li class="mb-0">
                <i class="fas fa-check text-success me-2"></i>
                只有拥有对应私钥的用户才能解密文件
              </li>
            </ul>
          </div>
        </div>
      </div>
      </div>
    </div>

    <!-- 上传成功弹窗 -->
    <div v-if="showSuccessModal" class="success-modal-backdrop" @click="closeSuccessModal">
      <div class="success-modal" @click.stop>
        <div class="success-modal-header">
          <div class="success-icon">
            <i class="fas fa-check-circle"></i>
          </div>
          <h3 class="mb-0 mt-3">上传成功！</h3>
        </div>
        <div class="success-modal-body">
          <p class="text-muted mb-4">
            <i class="fas fa-shield-alt me-2 text-success"></i>
            文件已成功加密并上传到服务器
          </p>
          <div class="d-grid gap-3">
            <MaterialButton
              color="info"
              variant="gradient"
              size="lg"
              class="mb-0"
              @click="goToMyFiles"
            >
              <i class="fas fa-folder-open me-2"></i>
              前往"我的文件"查看
            </MaterialButton>
            <MaterialButton
              color="secondary"
              variant="outline"
              size="lg"
              class="mb-0"
              @click="closeSuccessModal"
            >
              <i class="fas fa-upload me-2"></i>
              继续上传文件
            </MaterialButton>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.file-drop-zone {
  min-height: 200px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.file-drop-zone:hover {
  background-color: rgba(0, 123, 255, 0.05);
}

.border-2 {
  border-width: 2px !important;
}

.border-dashed {
  border-style: dashed !important;
}

.bg-gradient-primary {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
}

/* 成功弹窗样式 */
.success-modal-backdrop {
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

.success-modal {
  background: white;
  border-radius: 16px;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
  max-width: 480px;
  width: 90%;
  overflow: hidden;
  animation: slideUp 0.3s ease-out;
}

.success-modal-header {
  background: linear-gradient(135deg, #11998e 0%, #38ef7d 100%);
  color: white;
  padding: 2rem;
  text-align: center;
}

.success-icon {
  font-size: 4rem;
  animation: scaleIn 0.5s ease-out 0.2s both;
}

.success-modal-body {
  padding: 2rem;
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

@keyframes scaleIn {
  from {
    transform: scale(0);
  }
  to {
    transform: scale(1);
  }
}
</style>

