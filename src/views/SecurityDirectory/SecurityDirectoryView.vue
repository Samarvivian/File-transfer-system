<script setup>
import { ref, computed, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { useUserStore } from '@/stores/user';
import { searchUsers, getUserPublicKey, verifyPublicKeySignature } from '@/api/directory';
import MaterialButton from '@/components/MaterialButton.vue';
import MaterialAlert from '@/components/MaterialAlert.vue';
import MaterialBadge from '@/components/MaterialBadge.vue';
import MaterialInput from '@/components/MaterialInput.vue';

const router = useRouter();
const userStore = useUserStore();

// 搜索相关
const searchQuery = ref('');
const searchResults = ref([]);
const isSearching = ref(false);
const selectedUser = ref(null);
const userPublicKey = ref(null);
const isLoadingKey = ref(false);
const keyVerificationResult = ref(null);

// 消息提示
const alertMessage = ref('');
const alertType = ref('success');

// 已保存的用户（用于公钥过期提醒）
const savedUsers = ref([]);

// 计算属性
const hasSearchResults = computed(() => searchResults.value.length > 0);
const hasSelectedUser = computed(() => selectedUser.value !== null);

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
 * 格式化日期
 */
const formatDate = (dateString) => {
  if (!dateString) return '未知';
  const date = new Date(dateString);
  return date.toLocaleString('zh-CN');
};

/**
 * 检查公钥是否过期（如果用户更新了公钥）
 */
const isPublicKeyExpired = (user, savedPublicKeyId) => {
  if (!savedPublicKeyId || !user.publicKeyId) return false;
  return savedPublicKeyId !== user.publicKeyId;
};

/**
 * 搜索用户
 */
const handleSearch = async () => {
  if (!searchQuery.value.trim()) {
    showAlert('请输入用户名或邮箱进行搜索', 'warning');
    return;
  }

  isSearching.value = true;
  clearAlert();
  searchResults.value = [];
  selectedUser.value = null;
  userPublicKey.value = null;
  keyVerificationResult.value = null;

  try {
    const result = await searchUsers(searchQuery.value.trim());
    
    if (result.success) {
      searchResults.value = result.data.results || [];
      if (searchResults.value.length === 0) {
        showAlert('未找到匹配的用户', 'info');
      } else {
        showAlert(`找到 ${searchResults.value.length} 个匹配的用户`, 'success');
      }
    } else {
      showAlert(result.message || '搜索失败', 'error');
    }
  } catch (error) {
    console.error('搜索用户失败:', error);
    showAlert('搜索失败，请重试', 'error');
  } finally {
    isSearching.value = false;
  }
};

/**
 * 选择用户并查看公钥
 */
const selectUser = async (user) => {
  selectedUser.value = user;
  userPublicKey.value = null;
  keyVerificationResult.value = null;
  
  // 显示公钥过期提醒（如果该用户已保存）
  const savedUser = savedUsers.value.find(u => u.userId === user.userId);
  if (savedUser && savedUser.publicKeyId !== user.publicKeyId) {
    showAlert(`⚠️ 该用户的公钥已更新，请重新获取公钥`, 'warning');
  }

  // 自动加载公钥
  await loadPublicKey(user.userId);
};

/**
 * 加载用户公钥
 */
const loadPublicKey = async (userId) => {
  if (!userId) return;

  isLoadingKey.value = true;
  clearAlert();

  try {
    const result = await getUserPublicKey(userId);
    
    if (result.success) {
      userPublicKey.value = result.data;
      
      // 验证公钥签名
      if (userPublicKey.value.publicKey) {
        await verifyPublicKey(userPublicKey.value);
      }
      
      showAlert('公钥加载成功', 'success');
    } else {
      showAlert(result.message || '获取公钥失败', 'error');
      userPublicKey.value = null;
    }
  } catch (error) {
    console.error('加载公钥失败:', error);
    showAlert('加载公钥失败，请重试', 'error');
    userPublicKey.value = null;
  } finally {
    isLoadingKey.value = false;
  }
};

/**
 * 验证公钥签名
 */
const verifyPublicKey = async (keyData) => {
  if (!keyData.publicKey) return;

  try {
    const result = await verifyPublicKeySignature(
      keyData.publicKey,
      keyData.signature,
      keyData.signedBy
    );
    
    keyVerificationResult.value = result.data || { isValid: false, signedBy: keyData.signedBy || 'none' };
  } catch (error) {
    console.error('验证签名失败:', error);
    keyVerificationResult.value = { isValid: false, signedBy: 'none' };
  }
};

/**
 * 复制公钥到剪贴板
 */
const copyPublicKey = async () => {
  if (!userPublicKey.value || !userPublicKey.value.publicKey) {
    showAlert('没有可复制的公钥', 'warning');
    return;
  }

  try {
    await navigator.clipboard.writeText(userPublicKey.value.publicKey);
    showAlert('公钥已复制到剪贴板', 'success');
  } catch (error) {
    console.error('复制失败:', error);
    showAlert('复制失败，请手动复制', 'error');
  }
};

/**
 * 保存用户到本地（用于公钥过期提醒）
 */
const saveUser = () => {
  if (!selectedUser.value || !userPublicKey.value) {
    showAlert('请先选择用户并加载公钥', 'warning');
    return;
  }

  const savedUserIndex = savedUsers.value.findIndex(u => u.userId === selectedUser.value.userId);
  const userToSave = {
    userId: selectedUser.value.userId,
    username: selectedUser.value.username,
    email: selectedUser.value.email,
    publicKeyId: userPublicKey.value.publicKeyId,
    updatedAt: userPublicKey.value.updatedAt,
    savedAt: new Date().toISOString(),
  };

  if (savedUserIndex >= 0) {
    savedUsers.value[savedUserIndex] = userToSave;
    showAlert('用户信息已更新', 'success');
  } else {
    savedUsers.value.push(userToSave);
    showAlert('用户已保存到本地', 'success');
  }

  // 保存到 localStorage
  localStorage.setItem('securityDirectory_savedUsers', JSON.stringify(savedUsers.value));
};

/**
 * 获取签名者显示信息
 */
const getSignatureInfo = () => {
  if (!keyVerificationResult.value) return { text: '未知', color: 'secondary' };
  
  const signedBy = keyVerificationResult.value.signedBy || 'none';
  const isValid = keyVerificationResult.value.isValid || false;

  if (signedBy === 'server' && isValid) {
    return { text: '服务器签名（已验证）', color: 'success' };
  } else if (signedBy === 'server' && !isValid) {
    return { text: '服务器签名（验证失败）', color: 'danger' };
  } else if (signedBy === 'self') {
    return { text: '自签名（未经验证）', color: 'warning' };
  } else {
    return { text: '未签名', color: 'secondary' };
  }
};

/**
 * 获取算法显示名称
 */
const getAlgorithmDisplay = (algorithm) => {
  if (!algorithm) return '未知';
  
  // 解析算法版本
  if (algorithm.includes('Dilithium')) {
    const match = algorithm.match(/Dilithium[-\s]?(\d+)/i);
    return match ? `Dilithium-${match[1]}` : algorithm;
  } else if (algorithm.includes('Kyber')) {
    const match = algorithm.match(/Kyber[-\s]?(\d+)/i);
    return match ? `Kyber-${match[1]}` : algorithm;
  }
  
  return algorithm;
};

/**
 * 初始化：从 localStorage 加载已保存的用户
 */
onMounted(() => {
  if (!userStore.isAuthenticated) {
    router.push('/auth/signin-up');
    return;
  }

  // 加载已保存的用户
  try {
    const saved = localStorage.getItem('securityDirectory_savedUsers');
    if (saved) {
      savedUsers.value = JSON.parse(saved);
    }
  } catch (error) {
    console.error('加载已保存用户失败:', error);
  }
});
</script>

<template>
  <div class="security-directory-container">
    <!-- 页面标题 -->
    <div class="page-header mb-4">
      <h2 class="mb-2">
        <i class="fas fa-shield-alt me-2 text-primary"></i>
        安全目录
      </h2>
      <p class="text-muted">
        搜索用户、查看公钥、验证签名，确保通信安全
      </p>
    </div>

    <!-- 提示信息 -->
    <MaterialAlert
      v-if="alertMessage"
      :color="alertType === 'success' ? 'success' : alertType === 'error' ? 'danger' : alertType === 'warning' ? 'warning' : 'info'"
      dismissible
      class="mb-4"
      @dismiss="clearAlert"
    >
      {{ alertMessage }}
    </MaterialAlert>

    <!-- 用户搜索区域 -->
    <div class="card shadow-sm border-0 mb-4">
      <div class="card-header bg-gradient-primary text-white">
        <h5 class="mb-0">
          <i class="fas fa-search me-2"></i>
          🔍 用户搜索
        </h5>
      </div>
      <div class="card-body">
        <div class="search-box">
          <div class="flex-grow-1 me-3">
            <MaterialInput
              v-model="searchQuery"
              type="text"
              placeholder="输入用户名或邮箱搜索..."
              @keyup.enter="handleSearch"
            />
          </div>
          <MaterialButton
            variant="gradient"
            color="primary"
            size="md"
            @click="handleSearch"
            :disabled="isSearching || !searchQuery.trim()"
          >
            <i class="fas fa-search me-2" :class="{ 'fa-spin': isSearching }"></i>
            {{ isSearching ? '搜索中...' : '搜索' }}
          </MaterialButton>
        </div>

        <!-- 搜索结果 -->
        <div v-if="hasSearchResults" class="search-results mt-4">
          <h6 class="mb-3">
            <i class="fas fa-users me-2"></i>
            搜索结果 ({{ searchResults.length }})
          </h6>
          <div class="list-group">
            <div
              v-for="user in searchResults"
              :key="user.userId"
              class="list-group-item list-group-item-action"
              :class="{ 'active': selectedUser && selectedUser.userId === user.userId }"
              @click="selectUser(user)"
              style="cursor: pointer;"
            >
              <div class="d-flex justify-content-between align-items-center">
                <div>
                  <h6 class="mb-1">
                    <i class="fas fa-user me-2"></i>
                    {{ user.username }}
                  </h6>
                  <small class="text-muted">
                    <i class="fas fa-envelope me-1"></i>
                    {{ user.email || '未设置邮箱' }}
                  </small>
                </div>
                <div class="text-end">
                  <MaterialBadge v-if="user.publicKeyId" color="success" variant="gradient" size="sm">
                    <i class="fas fa-key me-1"></i>
                    有公钥
                  </MaterialBadge>
                  <MaterialBadge v-else color="secondary" size="sm">
                    无公钥
                  </MaterialBadge>
                  <br>
                  <small class="text-muted">
                    注册于 {{ formatDate(user.createdAt) }}
                  </small>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 公钥查看区域 -->
    <div v-if="hasSelectedUser" class="card shadow-sm border-0 mb-4">
      <div class="card-header bg-gradient-info text-white">
        <h5 class="mb-0">
          <i class="fas fa-key me-2"></i>
          🧾 公钥查看
        </h5>
      </div>
      <div class="card-body">
        <!-- 用户信息 -->
        <div class="user-info mb-4">
          <h6>
            <i class="fas fa-user-circle me-2"></i>
            {{ selectedUser.username }}
          </h6>
          <p class="text-muted mb-2">
            <i class="fas fa-envelope me-2"></i>
            {{ selectedUser.email || '未设置邮箱' }}
          </p>
          <MaterialButton
            variant="outline"
            color="info"
            size="sm"
            @click="saveUser"
            class="mt-2"
          >
            <i class="fas fa-bookmark me-2"></i>
            保存用户（用于过期提醒）
          </MaterialButton>
        </div>

        <!-- 加载公钥 -->
        <div v-if="!userPublicKey && !isLoadingKey" class="text-center py-4">
          <MaterialButton
            variant="gradient"
            color="info"
            size="md"
            @click="loadPublicKey(selectedUser.userId)"
          >
            <i class="fas fa-download me-2"></i>
            加载公钥
          </MaterialButton>
        </div>

        <!-- 加载中 -->
        <div v-if="isLoadingKey" class="text-center py-4">
          <div class="spinner-border text-info" role="status">
            <span class="visually-hidden">加载中...</span>
          </div>
          <p class="mt-3 text-muted">正在加载公钥...</p>
        </div>

        <!-- 公钥信息 -->
        <div v-if="userPublicKey" class="public-key-info">
          <!-- 公钥元信息 -->
          <div class="key-meta mb-4">
            <div class="row">
              <div class="col-md-6 mb-3">
                <strong>
                  <i class="fas fa-fingerprint me-2"></i>
                  算法：
                </strong>
                <MaterialBadge color="info" variant="gradient" size="sm" class="ms-2">
                  {{ getAlgorithmDisplay(userPublicKey.algorithm) }}
                </MaterialBadge>
              </div>
              <div class="col-md-6 mb-3">
                <strong>
                  <i class="fas fa-id-badge me-2"></i>
                  公钥ID：
                </strong>
                <code>{{ userPublicKey.publicKeyId || 'N/A' }}</code>
              </div>
              <div class="col-md-6 mb-3">
                <strong>
                  <i class="fas fa-calendar-plus me-2"></i>
                  创建时间：
                </strong>
                {{ formatDate(userPublicKey.createdAt) }}
              </div>
              <div class="col-md-6 mb-3">
                <strong>
                  <i class="fas fa-calendar-check me-2"></i>
                  更新时间：
                </strong>
                {{ formatDate(userPublicKey.updatedAt) }}
              </div>
            </div>
          </div>

          <!-- 公钥验证信息 -->
          <div class="key-verification mb-4">
            <h6 class="mb-3">
              <i class="fas fa-shield-check me-2"></i>
              🔏 公钥验证
            </h6>
            <div class="alert alert-info">
              <div class="d-flex justify-content-between align-items-center">
                <span>
                  <strong>签名者：</strong>
                  <MaterialBadge
                    :color="getSignatureInfo().color"
                    :variant="keyVerificationResult?.isValid ? 'gradient' : 'outline'"
                    size="sm"
                    class="ms-2"
                  >
                    {{ getSignatureInfo().text }}
                  </MaterialBadge>
                </span>
                <span v-if="userPublicKey.signatureDate" class="text-muted">
                  <small>{{ formatDate(userPublicKey.signatureDate) }}</small>
                </span>
              </div>
            </div>
          </div>

          <!-- 公钥内容 -->
          <div class="public-key-content">
            <h6 class="mb-3">
              <i class="fas fa-key me-2"></i>
              公钥内容：
            </h6>
            <div class="card bg-light">
              <div class="card-body">
                <div class="d-flex justify-content-between align-items-start mb-2">
                  <small class="text-muted">Base64 编码的公钥</small>
                  <MaterialButton
                    variant="outline"
                    color="info"
                    size="sm"
                    @click="copyPublicKey"
                  >
                    <i class="fas fa-copy me-1"></i>
                    复制
                  </MaterialButton>
                </div>
                <pre class="mb-0 public-key-text"><code>{{ userPublicKey.publicKey }}</code></pre>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 公钥过期提醒区域（已保存的用户） -->
    <div v-if="savedUsers.length > 0" class="card shadow-sm border-0">
      <div class="card-header bg-gradient-warning text-white">
        <h5 class="mb-0">
          <i class="fas fa-bell me-2"></i>
          📅 公钥过期提醒
        </h5>
      </div>
      <div class="card-body">
        <p class="text-muted mb-3">
          以下用户的公钥可能已更新，建议重新获取：
        </p>
        <div class="list-group">
          <div
            v-for="savedUser in savedUsers"
            :key="savedUser.userId"
            class="list-group-item"
          >
            <div class="d-flex justify-content-between align-items-center">
              <div>
                <h6 class="mb-1">{{ savedUser.username }}</h6>
                <small class="text-muted">
                  保存的公钥ID: {{ savedUser.publicKeyId }}
                </small>
              </div>
              <MaterialButton
                variant="outline"
                color="warning"
                size="sm"
                @click="searchQuery = savedUser.username; handleSearch()"
              >
                <i class="fas fa-search me-1"></i>
                重新检查
              </MaterialButton>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.security-directory-container {
  max-width: 1200px;
  margin: 0 auto;
}

.page-header {
  text-align: center;
}

.search-box {
  display: flex;
  gap: 1rem;
  align-items: flex-end;
}

.search-results {
  margin-top: 1.5rem;
}

.list-group-item {
  transition: all 0.2s;
}

.list-group-item:hover {
  background-color: #f8f9fa;
}

.list-group-item.active {
  background-color: #667eea;
  color: white;
}

.list-group-item.active .text-muted {
  color: rgba(255, 255, 255, 0.8) !important;
}

.public-key-text {
  font-size: 0.875rem;
  max-height: 300px;
  overflow-y: auto;
  word-wrap: break-word;
  white-space: pre-wrap;
  background-color: #fff;
  padding: 1rem;
  border-radius: 0.25rem;
}

.key-meta {
  background-color: #f8f9fa;
  padding: 1rem;
  border-radius: 0.5rem;
}

.bg-gradient-primary {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
}

.bg-gradient-info {
  background: linear-gradient(135deg, #17a2b8 0%, #138496 100%);
}

.bg-gradient-warning {
  background: linear-gradient(135deg, #ffc107 0%, #ff9800 100%);
}

.user-info {
  background-color: #f8f9fa;
  padding: 1rem;
  border-radius: 0.5rem;
}
</style>

