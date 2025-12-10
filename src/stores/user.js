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
     * 获取当前用户ID
     */
    userId: (state) => {
      return state.currentUser?.userId || null;
    },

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
     * 注册新用户（不生成密钥对，可在设置中稍后生成）
     * @param {Object} userData - 用户数据 { email, password, username }
     * @param {Function} onProgress - 进度回调函数 (step: string, progress: number) => void
     */
    async register(userData, onProgress = null) {
      try {
        // 步骤1: 调用注册API（不带公钥）
        if (onProgress) onProgress("正在注册用户...", 20);
        let registerResult;
        try {
          registerResult = await registerUser({
            username: userData.username || userData.email.split("@")[0],
            email: userData.email,
            password: userData.password,
            publicKey: undefined,
            algorithm: "Dilithium-3",
          });
        } catch (apiError) {
          if (onProgress) onProgress("注册失败", 20);
          console.error("注册API调用异常:", apiError);
          return {
            success: false,
            message: apiError.message || "注册失败，请重试。",
          };
        }
        if (!registerResult || !registerResult.success) {
          if (onProgress) onProgress("注册失败", 20);
          return {
            success: false,
            message: registerResult?.message || "注册失败，请重试。",
          };
        }
        if (onProgress) onProgress("注册成功，保存用户信息...", 60);

        // 步骤2: 保存用户信息到本地（不保存密钥对）
        this.currentUser = {
          userId: registerResult.data.userId,
          email: userData.email,
          username: userData.username || userData.email.split("@")[0],
          publicKeyId: registerResult.data.publicKeyId,
          createdAt: registerResult.data.createdAt || new Date().toISOString(),
        };
        this.keyPair = null;
        this.isAuthenticated = true;
        try {
          localStorage.setItem("user", JSON.stringify(this.currentUser));
          localStorage.removeItem("keyPair");
          if (registerResult.data.token) {
            localStorage.setItem("authToken", registerResult.data.token);
          }
        } catch (storageError) {
          console.warn("保存到本地存储失败:", storageError);
        }
        if (onProgress) onProgress("注册完成！", 100);
        return {
          success: true,
          message: "注册成功！您可以在设置中生成密钥对。",
        };
      } catch (error) {
        console.error("注册失败:", error);
        return {
          success: false,
          message: error.message || "注册失败，请重试。",
        };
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
     * 重新生成 Kyber 和 Dilithium 密钥对并上传公钥到服务器
     */
    async regenerateKeyPair() {
      try {
        if (!this.currentUser || !this.currentUser.userId) {
          return { success: false, message: "请先登录" };
        }

        console.log("🔄 开始重新生成密钥对...");
        
        // 1. 生成新的密钥对
        const kem = await generatePQCKeyPair();
        const sig = generateDilithiumKeyPair();
        const newKeyPair = { kem, sig };
        
        console.log("✅ 新密钥对生成成功");
        
        // 2. 上传新的公钥到服务器
        console.log("📤 正在上传新公钥到服务器...");
        
        const uploadSig = await uploadPublicKey(
          this.currentUser.userId,
          sig.publicKey,
          'Dilithium-3'
        );
        
        const uploadKem = await uploadPublicKey(
          this.currentUser.userId,
          kem.publicKey,
          'Kyber-1024'  // 使用正确的算法名称
        );
        
        if (!uploadSig.success || !uploadKem.success) {
          console.error("❌ 上传公钥失败:", uploadSig.message, uploadKem.message);
          return {
            success: false,
            message: '密钥生成成功，但上传公钥失败: ' + (uploadSig.message || uploadKem.message || '未知错误'),
          };
        }
        
        console.log("✅ 公钥上传成功");
        
        // 3. 保存到本地
        this.keyPair = newKeyPair;
        localStorage.setItem("keyPair", JSON.stringify(newKeyPair));
        
        // 4. 更新用户公钥ID
        if (uploadSig.data && uploadSig.data.publicKeyId) {
          this.currentUser.publicKeyId = uploadSig.data.publicKeyId;
          localStorage.setItem('user', JSON.stringify(this.currentUser));
        }
        
        console.log("✅ 密钥对重新生成完成，公钥已同步到服务器");
        
        return {
          success: true,
          message: "已重新生成密钥对并上传公钥，好友现在可以看到您的新公钥！",
        };
      } catch (error) {
        console.error("❌ 重新生成密钥对失败:", error);
        return {
          success: false,
          message: "重新生成密钥对失败: " + error.message,
        };
      }
    },

    /**
     * 生成 Kyber 和 Dilithium 密钥对并上传公钥
     * @param {Function} onProgress - 进度回调函数 (step: string, progress: number) => void
     */
    async generateKeyPair(onProgress = null, extraEntropy = null) {
      try {
        if (!this.currentUser || !this.currentUser.userId) {
          return { success: false, message: "请先登录" };
        }
        if (onProgress) onProgress("生成 Kyber 密钥对...", 0);
        const kem = await generatePQCKeyPair();
        if (onProgress) onProgress("生成 Dilithium 密钥对...", 10);
        const sig = generateDilithiumKeyPair(extraEntropy);
        const keyPair = { kem, sig };
        if (onProgress) onProgress("密钥对生成完成", 30);
        // 步骤2: 上传公钥
        if (onProgress) onProgress("正在上传公钥...", 40);
        // 先上传 Dilithium
        const uploadSig = await uploadPublicKey(
          this.currentUser.userId,
          sig.publicKey,
          "Dilithium-3"
        );
        // 再上传 Kyber
        const uploadKem = await uploadPublicKey(
          this.currentUser.userId,
          kem.publicKey,
          "Kyber-1024"  // 已更新为 Kyber-1024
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
     * 删除用户账户（注销）
     * @param {string} password - 用户密码（确认）
     */
    async deleteAccount(password) {
      try {
        if (!this.currentUser || !this.currentUser.userId) {
          return { success: false, message: "请先登录" };
        }

        // 调用后端删除 API
        const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || "http://localhost:3000/api";
        const url = `${apiBaseUrl}/users/${this.currentUser.userId}`;
        
        console.log("删除账户 - 发送请求到:", url);
        console.log("请求体:", { password });

        const response = await fetch(url, {
          method: "DELETE",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${localStorage.getItem("authToken") || ""}`,
          },
          body: JSON.stringify({ password }),
        });

        const result = await response.json();
        console.log("删除账户 - 响应:", result);

        if (!response.ok || !result.success) {
          return {
            success: false,
            message: result.message || "删除账户失败，请重试",
          };
        }

        // 清除本地数据
        this.logout();

        return {
          success: true,
          message: "账户已成功删除，所有数据已清理",
        };
      } catch (error) {
        console.error("删除账户失败:", error);
        return {
          success: false,
          message: error.message || "删除账户失败，请检查网络连接",
        };
      }
    },

    /**
     * 清除本地密钥对
     */
    clearKeyPair() {
      this.keyPair = null;
      try {
        localStorage.removeItem('keyPair');
      } catch (e) {
        console.warn('清除本地密钥对失败:', e);
      }
    },

    /**
     * 从服务器删除公钥
     */
    async deletePublicKeysFromServer() {
      if (!this.currentUser?.userId) {
        throw new Error('用户未登录');
      }

      try {
        // 删除 Kyber 公钥
        const kemResponse = await fetch(
          `http://localhost:3000/api/users/${this.currentUser.userId}/public-key`,
          {
            method: 'DELETE',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              algorithm: 'Kyber-768',
            }),
          }
        );

        // 删除 Dilithium 公钥
        const sigResponse = await fetch(
          `http://localhost:3000/api/users/${this.currentUser.userId}/public-key`,
          {
            method: 'DELETE',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              algorithm: 'Dilithium-3',
            }),
          }
        );

        if (!kemResponse.ok && !sigResponse.ok) {
          throw new Error('删除公钥失败');
        }

        return { success: true, message: '公钥已从服务器删除' };
      } catch (error) {
        console.error('删除公钥失败:', error);
        throw error;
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


