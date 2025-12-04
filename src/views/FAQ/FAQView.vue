<script setup>
import { ref } from 'vue';
import MaterialAlert from '@/components/MaterialAlert.vue';
import MaterialButton from '@/components/MaterialButton.vue';

const faqItems = ref([
  {
    id: 1,
    question: '什么是后量子密码学（PQC）？',
    answer: '后量子密码学是一种能够抵抗量子计算机攻击的加密算法。传统的加密算法（如RSA、ECC）在量子计算机面前会变得不安全，而后量子密码学算法（如Kyber、Dilithium）即使在量子计算机时代也能保证安全性。',
    icon: 'fa-shield-alt',
    category: '基础概念',
  },
  {
    id: 2,
    question: '文件是如何加密的？',
    answer: '文件采用混合加密方式：1. 每次上传时生成一个随机的AES-256-GCM会话密钥用于加密文件；2. 会话密钥使用您的公钥（Kyber算法）加密；3. 只有拥有对应私钥的用户才能解密文件。',
    icon: 'fa-lock',
    category: '加密原理',
  },
  {
    id: 3,
    question: '我的私钥安全吗？',
    answer: '私钥仅存储在您的浏览器本地，不会上传到服务器。即使服务器被攻击，攻击者也无法获取您的私钥，因此无法解密您的文件。',
    icon: 'fa-key',
    category: '安全相关',
  },
  {
    id: 4,
    question: '如何生成密钥对？',
    answer: '注册时可以选择是否生成密钥对，也可以登录后在"设置"页面生成。密钥对生成后，公钥会自动上传到服务器，私钥保存在浏览器本地。',
    icon: 'fa-cog',
    category: '使用指南',
  },
  {
    id: 5,
    question: '忘记私钥怎么办？',
    answer: '私钥无法恢复。如果丢失了私钥，您将无法解密已上传的文件。建议妥善保管私钥，可以导出私钥并保存在安全的地方。',
    icon: 'fa-exclamation-triangle',
    category: '安全相关',
  },
  {
    id: 6,
    question: '支持哪些文件类型？',
    answer: '系统支持所有文件类型，包括文档、图片、视频、压缩包等。文件在加密后上传，服务器只存储加密后的文件，无法查看原始内容。',
    icon: 'fa-file',
    category: '使用指南',
  },
  {
    id: 7,
    question: '文件大小有限制吗？',
    answer: '目前没有严格的文件大小限制，但建议单个文件不超过100MB，以确保上传和下载的稳定性。',
    icon: 'fa-hdd',
    category: '使用指南',
  },
  {
    id: 8,
    question: '如何分享文件？',
    answer: '文件通过文件ID进行分享。上传文件后会获得一个唯一的文件ID，您可以将其分享给其他用户。对方需要您的公钥才能解密文件。',
    icon: 'fa-share-alt',
    category: '使用指南',
  },
]);

const expandedItems = ref(new Set());

const toggleItem = (id) => {
  if (expandedItems.value.has(id)) {
    expandedItems.value.delete(id);
  } else {
    expandedItems.value.add(id);
  }
};

const categories = ['基础概念', '加密原理', '安全相关', '使用指南'];
</script>

<template>
  <div class="faq-container">
    <!-- 页面标题 -->
    <div class="page-header mb-5">
      <h2 class="mb-2">
        <i class="fas fa-question-circle me-2 text-primary"></i>
        常见问题
      </h2>
      <p class="text-muted">
        解答您在使用过程中可能遇到的问题
      </p>
    </div>

    <!-- FAQ列表 -->
    <div class="faq-list">
      <div
        v-for="category in categories"
        :key="category"
        class="category-section mb-4"
      >
        <h4 class="category-title mb-3">
          <i class="fas fa-tag me-2"></i>
          {{ category }}
        </h4>
        <div class="faq-items">
          <div
            v-for="item in faqItems.filter(i => i.category === category)"
            :key="item.id"
            class="faq-item card shadow-sm border-0 mb-3"
          >
            <div
              class="faq-question card-header bg-light"
              :class="{ active: expandedItems.has(item.id) }"
              @click="toggleItem(item.id)"
            >
              <div class="d-flex align-items-center justify-content-between">
                <div class="d-flex align-items-center">
                  <i class="fas me-3" :class="item.icon" style="color: #667eea;"></i>
                  <h6 class="mb-0">{{ item.question }}</h6>
                </div>
                <i
                  class="fas fa-chevron-down"
                  :class="{ 'fa-chevron-up': expandedItems.has(item.id) }"
                  style="transition: transform 0.3s ease;"
                ></i>
              </div>
            </div>
            <div
              v-if="expandedItems.has(item.id)"
              class="faq-answer card-body"
            >
              <p class="mb-0 text-muted">{{ item.answer }}</p>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 联系支持 -->
    <div class="support-section mt-5">
      <div class="card shadow border-0 bg-gradient-primary text-white">
        <div class="card-body text-center p-4">
          <i class="fas fa-headset fa-3x mb-3"></i>
          <h5 class="mb-2">还有其他问题？</h5>
          <p class="mb-3">如果您的问题在这里找不到答案，请联系我们的技术支持团队。</p>
          <MaterialButton
            variant="outline"
            color="white"
            size="md"
          >
            <i class="fas fa-envelope me-2"></i>
            联系支持
          </MaterialButton>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.faq-container {
  max-width: 900px;
  margin: 0 auto;
}

.page-header {
  text-align: center;
}

.category-title {
  color: #667eea;
  font-weight: 600;
  padding-bottom: 0.5rem;
  border-bottom: 2px solid #e0e0e0;
}

.faq-item {
  transition: all 0.3s ease;
  cursor: pointer;
}

.faq-item:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1) !important;
}

.faq-question {
  cursor: pointer;
  transition: all 0.3s ease;
  user-select: none;
}

.faq-question:hover {
  background-color: #f8f9fa !important;
}

.faq-question.active {
  background-color: #e7f3ff !important;
}

.faq-answer {
  animation: slideDown 0.3s ease;
}

@keyframes slideDown {
  from {
    opacity: 0;
    max-height: 0;
  }
  to {
    opacity: 1;
    max-height: 500px;
  }
}

.bg-gradient-primary {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
}
</style>
