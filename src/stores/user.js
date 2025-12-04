import { defineStore } from "pinia";
import { generatePQCKeyPair, generateDilithiumKeyPair } from "@/utils/crypto";
import {
  registerUser,
  uploadPublicKey,
  updateUser,
  loginUser,
} from "@/api/auth";

export const useUserStore = defineStore("user", {
  state: () => ({
    // 当前登录用户
    currentUser: null,
    // 用户密钥对
    keyPair: null,
    // 是否已登录
    isAuthenticated: false,
  }),

  getters: {
    /**
     * 获取用户的公钥
     */
    publicKey: (state) => {
      return state.keyPair?.publicKey || null;
    },

    /**
     * 获取用户的私钥
     */
    privateKey: (state) => {
      return state.keyPair?.privateKey || null;
    },

    /**
     * 获取加密算法信息
     */
    algorithm: (state) => {
      return state.keyPair?.algorithm || null;
    },
  },

  actions: {
    /**
     * 注册新用户（同时生成 Kyber 和 Dilithium 密钥对，并分别上传公钥）
     * @param {Object} userData - 用户数据 { email, password, username, generateKeyPair }
     * @param {Function} onProgress - 进度回调函数 (step: string, progress: number) => void
     */
    async register(userData, onProgress = null) {
      try {
        const shouldGenerateKeyPair = userData.generateKeyPair === true;
        let keyPair = null;
        let kem = null;
        let sig = null;
        if (shouldGenerateKeyPair) {
          if (onProgress) onProgress('生成 Kyber 密钥对...', 0);
          kem = generatePQCKeyPair();
          if (onProgress) onProgress('生成 Dilithium 密钥对...', 10);
          sig = generateDilithiumKeyPair();
          keyPair = { kem, sig };
          if (onProgress) onProgress('密钥对生成完成', 30);
        } else {
          if (onProgress) onProgress('跳过密钥生成...', 10);
        }
        // 步骤2: 调用注册API（只带 Dilithium 公钥，兼容后端）
        if (onProgress) onProgress('正在注册用户...', 40);
        let registerResult;
        try {
          registerResult = await registerUser({
            username: userData.username || userData.email.split('@')[0],
            email: userData.email,
            password: userData.password,
            publicKey: sig ? sig.publicKey : undefined,
            algorithm: 'Dilithium-3',
          });
        } catch (apiError) {
          if (onProgress) onProgress('注册失败', 40);
          console.error('注册API调用异常:', apiError);
          return { success: false, message: apiError.message || '注册失败，请重试。' };
        }
        if (!registerResult || !registerResult.success) {
          if (onProgress) onProgress('注册失败', 40);
          return { success: false, message: registerResult?.message || '注册失败，请重试。' };
        }
        if (onProgress) onProgress('注册成功，上传公钥...', 60);
        // 步骤3: 上传 Kyber 公钥（注册接口只存 Dilithium，需单独上传 Kyber）
        if (shouldGenerateKeyPair && kem) {
          try {
            await uploadPublicKey(registerResult.data.userId, kem.publicKey, 'Kyber-768');
          } catch (e) {
            console.warn('上传 Kyber 公钥失败:', e);
          }
        }
        if (onProgress) onProgress('公钥上传完成', 80);
        // 步骤4: 保存用户信息和密钥对到本地
        this.currentUser = {
          userId: registerResult.data.userId,
          email: userData.email,
          username: userData.username || userData.email.split('@')[0],
          publicKeyId: registerResult.data.publicKeyId,
          createdAt: registerResult.data.createdAt || new Date().toISOString(),
        };
        this.keyPair = keyPair;
        this.isAuthenticated = true;
        try {
          localStorage.setItem('user', JSON.stringify(this.currentUser));
          if (keyPair) {
            localStorage.setItem('keyPair', JSON.stringify(this.keyPair));
          } else {
            localStorage.removeItem('keyPair');
          }
          if (registerResult.data.token) {
            localStorage.setItem('authToken', registerResult.data.token);
          }
        } catch (storageError) {
          console.warn('保存到本地存储失败:', storageError);
        }
        if (onProgress) onProgress('注册完成！', 100);
        return {
          success: true,
          message: shouldGenerateKeyPair
            ? '注册成功！已为您生成 Kyber 和 Dilithium 密钥对并上传公钥。'
            : '注册成功！您可以稍后在设置中生成密钥对。'
        };
      } catch (error) {
        console.error('注册失败:', error);
        return { success: false, message: error.message || '注册失败，请重试。' };
      }
    },

    /**
     * 用户登录
     * @param {Object} credentials - 登录凭据 { email, password }
     */
    async login(credentials) {
      try {
        // 调用真实的登录API
        const loginResult = await loginUser({
          email: credentials.email,
          password: credentials.password,
        });

        if (!loginResult.success) {
          return { 
            success: false, 
            message: loginResult.message || '登录失败，请检查您的凭据。' 
          };
        }

        // 保存认证令牌（loginUser API 已经将 token 保存到 localStorage）
        const token = localStorage.getItem('authToken');
        
        // 设置当前用户信息
        // 如果登录返回了完整 profile，优先使用它（包含 avatar 等字段）
        const profile = loginResult.data.profile || null;
        this.currentUser = profile
          ? {
              userId: profile.userId || loginResult.data.userId,
              username: profile.username || loginResult.data.username,
              email: profile.email || loginResult.data.email,
              avatar: profile.avatar || null,
              publicKeyId: profile.publicKeyId || profile.publicKeyId || null,
              createdAt: profile.createdAt || new Date().toISOString(),
            }
          : {
              userId: loginResult.data.userId,
              username: loginResult.data.username,
              email: loginResult.data.email,
              createdAt: new Date().toISOString(),
            };
        
  // 尝试从本地存储恢复密钥对
        const savedKeyPair = localStorage.getItem('keyPair');
        if (savedKeyPair) {
          try {
            this.keyPair = JSON.parse(savedKeyPair);
          } catch (e) {
            console.warn('无法解析保存的密钥对:', e);
            this.keyPair = null;
          }
        } else {
          this.keyPair = null;
        }

        this.isAuthenticated = true;
        
        // 保存用户信息到本地存储（包含 avatar）
        try {
          localStorage.setItem('user', JSON.stringify(this.currentUser));
        } catch (e) {
          console.warn('保存 user 到 localStorage 失败:', e);
        }
        
        return { success: true, message: '登录成功！' };
      } catch (error) {
        console.error('登录失败:', error);
        return { 
          success: false, 
          message: error.message || '登录失败，请检查您的凭据。' 
        };
      }
    },

    /**
     * 用户登出
     */
    logout() {
      this.currentUser = null;
      this.keyPair = null;
      this.isAuthenticated = false;
      localStorage.removeItem('user');
      localStorage.removeItem('keyPair');
      localStorage.removeItem('authToken');
    },

    /**
     * 重新生成 Kyber 和 Dilithium 密钥对
     */
    regenerateKeyPair() {
      const kem = generatePQCKeyPair();
      const sig = generateDilithiumKeyPair();
      const newKeyPair = { kem, sig };
      this.keyPair = newKeyPair;
      localStorage.setItem('keyPair', JSON.stringify(newKeyPair));
      return { success: true, message: '已重新生成 Kyber 和 Dilithium 密钥对！' };
    },

    /**
     * 生成 Kyber 和 Dilithium 密钥对并上传公钥
     * @param {Function} onProgress - 进度回调函数 (step: string, progress: number) => void
     */
    async generateKeyPair(onProgress = null, extraEntropy = null) {
      try {
        if (!this.currentUser || !this.currentUser.userId) {
          return { success: false, message: '请先登录' };
        }
        if (onProgress) onProgress('生成 Kyber 密钥对...', 0);
        const kem = generatePQCKeyPair();
        if (onProgress) onProgress('生成 Dilithium 密钥对...', 10);
        const sig = generateDilithiumKeyPair(extraEntropy);
        const keyPair = { kem, sig };
        if (onProgress) onProgress('密钥对生成完成', 30);
        // 步骤2: 上传公钥
        if (onProgress) onProgress('正在上传公钥...', 40);
        // 先上传 Dilithium
        const uploadSig = await uploadPublicKey(
          this.currentUser.userId,
          sig.publicKey,
          'Dilithium-3'
        );
        // 再上传 Kyber
        const uploadKem = await uploadPublicKey(
          this.currentUser.userId,
          kem.publicKey,
          'Kyber-768'
        );
        if (!uploadSig.success || !uploadKem.success) {
          return {
            success: false,
            message: (uploadSig.message || '') + (uploadKem.message || '') || '上传公钥失败，请重试。'
          };
        }
        if (onProgress) onProgress('公钥上传成功', 80);
        // 步骤3: 保存密钥对到本地
        this.keyPair = keyPair;
        // 更新用户信息
        if (uploadSig.data && uploadSig.data.publicKeyId) {
          this.currentUser.publicKeyId = uploadSig.data.publicKeyId;
          localStorage.setItem('user', JSON.stringify(this.currentUser));
        }
        // 保存密钥对到本地存储
        localStorage.setItem('keyPair', JSON.stringify(this.keyPair));
        if (onProgress) onProgress('密钥生成完成！', 100);
        return {
          success: true,
          message: '已生成 Kyber 和 Dilithium 密钥对并上传公钥。'
        };
      } catch (error) {
        console.error('生成密钥对失败:', error);
        return {
          success: false,
          message: error.message || '生成密钥对失败，请重试。'
        };
      }
    },

    /**
     * 更新用户信息
     * @param {Object} userData - 要更新的用户数据 { username?, email?, password?, avatar? }
     * @returns {Promise<{success: boolean, message: string}>} 更新结果
     */
    async updateProfile(userData) {
      try {
        if (!this.currentUser || !this.currentUser.userId) {
          return { success: false, message: '请先登录' };
        }

        const result = await updateUser(this.currentUser.userId, userData);

        if (!result.success) {
          return { success: false, message: result.message || '更新失败，请重试' };
        }

        // 更新本地用户信息
        if (result.data) {
          this.currentUser = {
            ...this.currentUser,
            username: result.data.username || this.currentUser.username,
            email: result.data.email || this.currentUser.email,
            avatar: result.data.avatar !== undefined ? result.data.avatar : this.currentUser.avatar,
            updatedAt: result.data.updatedAt || new Date().toISOString(),
          };

          // 保存到本地存储
          localStorage.setItem('user', JSON.stringify(this.currentUser));
        }

        return { success: true, message: result.message || '用户信息更新成功' };
      } catch (error) {
        console.error('更新用户信息失败:', error);
        return { success: false, message: error.message || '更新失败，请重试' };
      }
    },

    /**
     * 初始化用户状态（从本地存储恢复）
     */
    init() {
      const savedUser = localStorage.getItem('user');
      const savedKeyPair = localStorage.getItem('keyPair');
      const authToken = localStorage.getItem('authToken');
      
      // 如果存在用户信息和认证token，恢复用户状态
      if (savedUser && authToken) {
        try {
          this.currentUser = JSON.parse(savedUser);
          // 如果有保存的密钥对，也恢复它
          if (savedKeyPair) {
            try {
              this.keyPair = JSON.parse(savedKeyPair);
            } catch (e) {
              console.warn('无法解析保存的密钥对:', e);
              this.keyPair = null;
            }
          } else {
            this.keyPair = null;
          }
          // 如果用户信息包含userId，设置已登录状态
          if (this.currentUser && this.currentUser.userId) {
            this.isAuthenticated = true;
          }
        } catch (e) {
          console.error('无法解析保存的用户信息:', e);
          // 如果解析失败，清除无效数据
          localStorage.removeItem('user');
          localStorage.removeItem('keyPair');
          localStorage.removeItem('authToken');
        }
      }
    },
  },
});


