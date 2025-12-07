<script setup>
import { ref, onMounted, nextTick, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useUserStore } from '@/stores/user';
import MaterialInput from '@/components/MaterialInput.vue';
import MaterialButton from '@/components/MaterialButton.vue';
import MaterialAlert from '@/components/MaterialAlert.vue';
import setMaterialInput from '@/assets/js/material-input';

const router = useRouter();
const userStore = useUserStore();

// 表单状态：'signin' 或 'signup'
const formMode = ref('signin');
const isLoading = ref(false);
const alertMessage = ref('');
const alertType = ref('success'); // 'success' | 'error'
const registerProgress = ref(0); // 注册进度 0-100
const registerStep = ref(''); // 当前步骤描述

// 密码强度状态
const passwordStrength = ref({
  score: 0, // 0-4 的分数
  message: '',
  color: 'danger',
  types: {
    hasLower: false,
    hasUpper: false,
    hasNumber: false,
    hasSpecial: false,
  },
});

// 登录表单数据
const signInForm = ref({
  email: '',
  password: '',
});

// 注册表单数据
const signUpForm = ref({
  username: '',
  email: '',
  password: '',
  confirmPassword: '',
});

onMounted(() => {
  setMaterialInput();
});

// 监听表单模式切换，重新初始化输入框
watch(formMode, async () => {
  await nextTick();
  setMaterialInput();
});

/**
 * 切换登录/注册模式
 */
const switchMode = async () => {
  formMode.value = formMode.value === 'signin' ? 'signup' : 'signin';
  clearAlert();
  // 清空表单
  if (formMode.value === 'signin') {
    signUpForm.value = {
      username: '',
      email: '',
      password: '',
      confirmPassword: '',
    };
  } else {
    signInForm.value = {
      email: '',
      password: '',
    };
  }
  // 等待 DOM 更新后重新初始化输入框
  await nextTick();
  setMaterialInput();
};

/**
 * 清除提示信息
 */
const clearAlert = () => {
  alertMessage.value = '';
};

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
 * 检查密码强度
 * 要求：至少包含大写、小写、特殊符号、数字中的三种
 */
const checkPasswordStrength = (password) => {
  if (!password) {
    passwordStrength.value = {
      score: 0,
      message: '',
      color: 'danger',
      types: {
        hasLower: false,
        hasUpper: false,
        hasNumber: false,
        hasSpecial: false,
      },
    };
    return;
  }

  const hasLower = /[a-z]/.test(password);
  const hasUpper = /[A-Z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSpecial = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password);

  const typesCount = [hasLower, hasUpper, hasNumber, hasSpecial].filter(Boolean).length;

  passwordStrength.value.types = {
    hasLower,
    hasUpper,
    hasNumber,
    hasSpecial,
  };

  // 计算分数和提示
  if (password.length < 6) {
    passwordStrength.value.score = 0;
    passwordStrength.value.message = '密码长度至少6位';
    passwordStrength.value.color = 'danger';
  } else if (typesCount < 3) {
    passwordStrength.value.score = 1;
    passwordStrength.value.message = '密码强度：弱 - 至少需要包含大写、小写、数字、特殊符号中的三种';
    passwordStrength.value.color = 'danger';
  } else if (typesCount === 3 && password.length < 8) {
    passwordStrength.value.score = 2;
    passwordStrength.value.message = '密码强度：中等';
    passwordStrength.value.color = 'warning';
  } else if (typesCount === 3 && password.length >= 8) {
    passwordStrength.value.score = 3;
    passwordStrength.value.message = '密码强度：良好';
    passwordStrength.value.color = 'info';
  } else if (typesCount === 4 && password.length >= 8) {
    passwordStrength.value.score = 4;
    passwordStrength.value.message = '密码强度：强';
    passwordStrength.value.color = 'success';
  }
};

// 监听密码输入，实时更新强度
watch(() => signUpForm.value.password, (newPassword) => {
  checkPasswordStrength(newPassword);
});

/**
 * 处理登录
 */
const handleSignIn = async () => {
  if (!signInForm.value.email || !signInForm.value.password) {
    showAlert('请输入邮箱和密码', 'error');
    return;
  }

  isLoading.value = true;
  clearAlert();

  try {
    const result = await userStore.login({
      email: signInForm.value.email,
      password: signInForm.value.password,
    });

    if (result.success) {
      showAlert(result.message, 'success');
      setTimeout(() => {
        router.push('/app/upload');
      }, 1000);
    } else {
      showAlert(result.message, 'error');
    }
  } catch (error) {
    showAlert('登录失败，请重试', 'error');
  } finally {
    isLoading.value = false;
  }
};

/**
 * 处理注册
 */
const handleSignUp = async () => {
  // 验证表单
  if (!signUpForm.value.username || !signUpForm.value.email || !signUpForm.value.password) {
    showAlert('请填写所有必填项', 'error');
    return;
  }

  if (signUpForm.value.password !== signUpForm.value.confirmPassword) {
    showAlert('两次输入的密码不一致', 'error');
    return;
  }

  if (signUpForm.value.password.length < 6) {
    showAlert('密码长度至少6位', 'error');
    return;
  }

  // 验证密码强度
  checkPasswordStrength(signUpForm.value.password);
  if (passwordStrength.value.score < 2) {
    showAlert('密码强度不足，请至少包含大写、小写、数字、特殊符号中的三种', 'error');
    return;
  }

  isLoading.value = true;
  registerProgress.value = 0;
  registerStep.value = '';
  clearAlert();

  try {
    // 进度回调函数
    const onProgress = (step, progress) => {
      registerStep.value = step;
      registerProgress.value = progress;
    };

    const result = await userStore.register({
      username: signUpForm.value.username,
      email: signUpForm.value.email,
      password: signUpForm.value.password,
    }, onProgress);

    if (result.success) {
      showAlert(result.message, 'success');
      setTimeout(() => {
        router.push('/app/upload');
      }, 1500);
    } else {
      showAlert(result.message, 'error');
    }
  } catch (error) {
    showAlert('注册失败，请重试', 'error');
  } finally {
    isLoading.value = false;
    registerProgress.value = 0;
    registerStep.value = '';
  }
};
</script>

<template>
  <div class="min-vh-100 d-flex flex-column flex-md-row">
    <!-- 左侧：系统介绍区域 -->
    <div class="col-lg-6 col-md-6 col-12 d-flex align-items-center justify-content-center position-relative" 
         style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); min-height: 40vh;">
      <div class="text-center text-white px-5">
        <div class="mb-4">
          <h1 class="display-3 font-weight-bolder mb-3">
            <i class="fas fa-shield-alt mb-3"></i><br />
            后量子安全文件传输系统
          </h1>
          <p class="lead mb-4">
            基于后量子密码学（PQC）技术，保护您的文件传输安全
          </p>
        </div>
        
        <div class="row justify-content-center mt-5">
          <div class="col-md-10">
            <div class="card bg-transparent border-white border-radius-lg shadow-lg mb-4">
              <div class="card-body text-white">
                <h5 class="font-weight-bold mb-3">
                  <i class="fas fa-key me-2"></i>支持的加密算法
                </h5>
                <ul class="list-unstyled text-start">
                  <li class="mb-2">
                    <i class="fas fa-check-circle me-2 text-success"></i>
                    <strong>Kyber-768</strong> - 密钥封装算法
                  </li>
                  <li class="mb-2">
                    <i class="fas fa-check-circle me-2 text-success"></i>
                    <strong>Dilithium</strong> - 数字签名算法
                  </li>
                  <li class="mb-2">
                    <i class="fas fa-check-circle me-2 text-success"></i>
                    <strong>AES-256-GCM</strong> - 对称加密算法
                  </li>
                </ul>
              </div>
            </div>
            
            <div class="card bg-transparent border-white border-radius-lg shadow-lg">
              <div class="card-body text-white">
                <h5 class="font-weight-bold mb-3">
                  <i class="fas fa-lock me-2"></i>安全特性
                </h5>
                <ul class="list-unstyled text-start mb-0">
                  <li class="mb-2">
                    <i class="fas fa-shield-alt me-2 text-info"></i>
                    抗量子计算机攻击
                  </li>
                  <li class="mb-2">
                    <i class="fas fa-user-shield me-2 text-info"></i>
                    端到端加密传输
                  </li>
                  <li class="mb-2">
                    <i class="fas fa-fingerprint me-2 text-info"></i>
                    数字签名验证
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>
      
      <!-- 装饰性背景图案 -->
      <div class="position-absolute top-0 start-0 w-100 h-100" style="opacity: 0.1; z-index: 0;">
        <svg width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path d="M 40 0 L 0 0 0 40" fill="none" stroke="white" stroke-width="1"/>
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#grid)" />
        </svg>
      </div>
    </div>

    <!-- 右侧：登录/注册表单区域 -->
    <div class="col-lg-6 col-md-6 col-12 d-flex align-items-center justify-content-center p-4" 
         style="background-color: #f8f9fa;">
      <div class="w-100" style="max-width: 450px;">
        <!-- 提示信息 -->
        <MaterialAlert 
          v-if="alertMessage" 
          :color="alertType === 'success' ? 'success' : 'danger'"
          dismissible
          class="mb-4"
        >
          {{ alertMessage }}
        </MaterialAlert>

        <!-- 登录表单卡片 -->
        <div v-if="formMode === 'signin'" class="card shadow-lg border-0">
          <div class="card-header p-0 position-relative mt-n4 mx-3 z-index-2">
            <div class="bg-gradient-primary shadow-primary border-radius-lg py-3 pe-1">
              <h4 class="text-white font-weight-bolder text-center mt-2 mb-0">
                登录
              </h4>
            </div>
          </div>
          <div class="card-body p-4">
            <form @submit.prevent="handleSignIn" role="form" class="text-start">
              <MaterialInput
                id="signin-email"
                :model-value="signInForm.email"
                @update:model-value="signInForm.email = $event"
                class="input-group-outline my-3"
                :label="{ text: '邮箱', class: 'form-label' }"
                type="email"
                required
              />
              <MaterialInput
                id="signin-password"
                :model-value="signInForm.password"
                @update:model-value="signInForm.password = $event"
                class="input-group-outline mb-3"
                :label="{ text: '密码', class: 'form-label' }"
                type="password"
                required
              />

              <div class="text-center">
                <MaterialButton
                  type="submit"
                  class="my-4 mb-2"
                  variant="gradient"
                  color="primary"
                  :disabled="isLoading"
                  fullWidth
                >
                  <span v-if="!isLoading">登录</span>
                  <span v-else>
                    <i class="fas fa-spinner fa-spin me-2"></i>登录中...
                  </span>
                </MaterialButton>
              </div>
              
              <p class="mt-4 text-sm text-center">
                还没有账号？
                <a
                  href="#"
                  @click.prevent="switchMode"
                  class="text-primary text-gradient font-weight-bold"
                  >立即注册</a
                >
              </p>
            </form>
          </div>
        </div>

        <!-- 注册表单卡片 -->
        <div v-if="formMode === 'signup'" class="card shadow-lg border-0">
          <div class="card-header p-0 position-relative mt-n4 mx-3 z-index-2">
            <div class="bg-gradient-success shadow-success border-radius-lg py-3 pe-1">
              <h4 class="text-white font-weight-bolder text-center mt-2 mb-0">
                注册
              </h4>

            </div>
          </div>
          <div class="card-body p-4">
            <form @submit.prevent="handleSignUp" role="form" class="text-start">
              <MaterialInput
                id="signup-username"
                :model-value="signUpForm.username"
                @update:model-value="signUpForm.username = $event"
                class="input-group-outline my-3"
                :label="{ text: '用户名', class: 'form-label' }"
                type="text"
                required
              />
              <MaterialInput
                id="signup-email"
                :model-value="signUpForm.email"
                @update:model-value="signUpForm.email = $event"
                class="input-group-outline my-3"
                :label="{ text: '邮箱', class: 'form-label' }"
                type="email"
                required
              />
              <MaterialInput
                id="signup-password"
                :model-value="signUpForm.password"
                @update:model-value="signUpForm.password = $event"
                class="input-group-outline my-3"
                :label="{ text: '密码', class: 'form-label' }"
                type="password"
                required
              />

              <!-- 密码强度提示 -->
              <div v-if="signUpForm.password" class="mb-3">
                <div class="d-flex align-items-center mb-2">
                  <small class="text-muted me-2">密码强度：</small>
                  <div class="flex-grow-1">
                    <div class="progress" style="height: 4px;">
                      <div 
                        class="progress-bar"
                        :class="`bg-${passwordStrength.color}`"
                        role="progressbar"
                        :style="{ width: (passwordStrength.score * 25) + '%' }"
                        :aria-valuenow="passwordStrength.score * 25"
                        aria-valuemin="0"
                        aria-valuemax="100"
                      ></div>
                    </div>
                  </div>
                </div>
                <small :class="`text-${passwordStrength.color}`">
                  {{ passwordStrength.message }}
                </small>
                <div class="mt-2">
                  <small class="text-muted d-block">密码要求：</small>
                  <div class="d-flex flex-wrap gap-2 mt-1">
                    <small :class="passwordStrength.types.hasLower ? 'text-success' : 'text-muted'">
                      <i :class="passwordStrength.types.hasLower ? 'fas fa-check-circle' : 'far fa-circle'"></i>
                      小写字母
                    </small>
                    <small :class="passwordStrength.types.hasUpper ? 'text-success' : 'text-muted'">
                      <i :class="passwordStrength.types.hasUpper ? 'fas fa-check-circle' : 'far fa-circle'"></i>
                      大写字母
                    </small>
                    <small :class="passwordStrength.types.hasNumber ? 'text-success' : 'text-muted'">
                      <i :class="passwordStrength.types.hasNumber ? 'fas fa-check-circle' : 'far fa-circle'"></i>
                      数字
                    </small>
                    <small :class="passwordStrength.types.hasSpecial ? 'text-success' : 'text-muted'">
                      <i :class="passwordStrength.types.hasSpecial ? 'fas fa-check-circle' : 'far fa-circle'"></i>
                      特殊符号
                    </small>
                  </div>
                  <small class="text-info d-block mt-1">
                    <i class="fas fa-info-circle me-1"></i>
                    至少需要包含以上四种中的三种，长度至少6位
                  </small>
                </div>
              </div>

              <MaterialInput
                id="signup-confirm-password"
                :model-value="signUpForm.confirmPassword"
                @update:model-value="signUpForm.confirmPassword = $event"
                class="input-group-outline mb-3"
                :label="{ text: '确认密码', class: 'form-label' }"
                type="password"
                required
              />

              <!-- 注册进度条 -->
              <div v-if="isLoading && registerStep" class="mb-3">
                <div class="d-flex justify-content-between mb-1">
                  <small class="text-muted">{{ registerStep }}</small>
                  <small class="text-muted">{{ registerProgress }}%</small>
                </div>
                <div class="progress" style="height: 6px;">
                  <div 
                    class="progress-bar bg-success" 
                    role="progressbar" 
                    :style="{ width: registerProgress + '%' }"
                    :aria-valuenow="registerProgress" 
                    aria-valuemin="0" 
                    aria-valuemax="100"
                  ></div>
                </div>
              </div>

              <div class="text-center">
                <MaterialButton
                  type="submit"
                  class="my-4 mb-2"
                  variant="gradient"
                  color="success"
                  :disabled="isLoading"
                  fullWidth
                >
                  <span v-if="!isLoading">注册</span>
                  <span v-else>
                    <i class="fas fa-spinner fa-spin me-2"></i>
                    <span v-if="registerStep">{{ registerStep }}</span>
                    <span v-else>注册中...</span>
                  </span>
                </MaterialButton>
              </div>
              
              <p class="mt-4 text-sm text-center">
                已有账号？
                <a
                  href="#"
                  @click.prevent="switchMode"
                  class="text-success text-gradient font-weight-bold"
                  >立即登录</a
                >
              </p>
            </form>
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
  background: linear-gradient(195deg, #667eea 0%, #764ba2 100%);
}

.bg-gradient-success {
  background: linear-gradient(195deg, #66bb6a 0%, #43a047 100%);
}

.text-primary {
  color: #667eea !important;
}

.text-success {
  color: #66bb6a !important;
}
</style>

