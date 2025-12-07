<script setup>
import { ref, onMounted } from 'vue';
import { useUserStore } from '@/stores/user';
import { getFriends, getIncomingRequests, sendFriendRequest, acceptFriendRequest, rejectFriendRequest, deleteFriend, validateUserEmail } from '@/api/friends';

const userStore = useUserStore();
const friends = ref([]);
const requests = ref([]);
const newFriendEmail = ref('');
const loading = ref(false);
const message = ref('');
const messageType = ref('success');
const selectedFriend = ref(null);
const showDetailModal = ref(false);
const isCheckingEmail = ref(false);
const isDeletingFriend = ref(false);

async function loadData() {
  if (!userStore.currentUser) return;
  loading.value = true;
  const uid = userStore.currentUser.userId;
  try {
    const f = await getFriends(uid);
    friends.value = f.results || f.data || [];
    const r = await getIncomingRequests(uid);
    requests.value = r.results || r.data || [];
  } catch (err) {
    console.error(err);
    message.value = '加载好友数据失败';
    messageType.value = 'error';
  } finally {
    loading.value = false;
  }
}

async function validateAndSendRequest() {
  if (!newFriendEmail.value.trim()) {
    message.value = '请输入邮箱地址';
    messageType.value = 'error';
    return;
  }

  message.value = '';
  isCheckingEmail.value = true;
  
  try {
    // 验证邮箱是否已注册
    const emailResult = await validateUserEmail(newFriendEmail.value.trim());
    
    if (!emailResult || !emailResult.success) {
      message.value = '该邮箱未注册，请重新输入';
      messageType.value = 'error';
      isCheckingEmail.value = false;
      return;
    }

    // 邮箱已注册，发送好友请求
    const fromUserId = userStore.currentUser.userId;
    const res = await sendFriendRequest(fromUserId, newFriendEmail.value.trim());
    
    if (res && res.success) {
      message.value = '好友请求已发送';
      messageType.value = 'success';
      newFriendEmail.value = '';
      await loadData();
    } else {
      message.value = res.message || '发送失败';
      messageType.value = 'error';
    }
  } catch (err) {
    console.error(err);
    message.value = '发送失败，请稍后重试';
    messageType.value = 'error';
  } finally {
    isCheckingEmail.value = false;
  }
}

async function onAccept(requestId) {
  const res = await acceptFriendRequest(requestId);
  if (res && res.success) {
    await loadData();
  }
}

async function onReject(requestId) {
  const res = await rejectFriendRequest(requestId);
  if (res && res.success) {
    await loadData();
  }
}

async function onDeleteFriend(friendId, friendName) {
  if (!confirm(`确定要删除好友 ${friendName} 吗？`)) return;
  
  isDeletingFriend.value = true;
  try {
    const res = await deleteFriend(userStore.currentUser.userId, friendId);
    if (res && res.success) {
      message.value = '好友已删除';
      messageType.value = 'success';
      if (selectedFriend.value && selectedFriend.value.userId === friendId) {
        closeFriendDetail();
      }
      await loadData();
    } else {
      message.value = res.message || '删除失败';
      messageType.value = 'error';
    }
  } catch (err) {
    console.error(err);
    message.value = '删除好友失败';
    messageType.value = 'error';
  } finally {
    isDeletingFriend.value = false;
  }
}

function openFriendDetail(friend) {
  selectedFriend.value = friend;
  showDetailModal.value = true;
}

function closeFriendDetail() {
  showDetailModal.value = false;
  selectedFriend.value = null;
}

function handleModalContextMenu(e) {
  e.preventDefault();
  closeFriendDetail();
}

onMounted(() => {
  loadData();
});
</script>

<template>
  <div class="friends-view container">
    <h3>我的朋友</h3>
    <div class="card mb-4">
      <div class="card-body">
        <h5>添加好友</h5>
        <div class="d-flex gap-2">
          <input v-model="newFriendEmail" class="form-control" placeholder="输入朋友的邮箱" />
          <button class="btn btn-primary" @click="validateAndSendRequest" :disabled="isCheckingEmail">
            <span v-if="!isCheckingEmail">发送请求</span>
            <span v-else>验证中...</span>
          </button>
        </div>
        <div class="mt-2" v-if="message" :class="`alert alert-${messageType === 'success' ? 'success' : 'danger'}`">{{ message }}</div>
      </div>
    </div>

    <div class="row">
      <div class="col-md-6">
        <div class="card mb-4">
          <div class="card-body">
            <h5>好友列表</h5>
            <div v-if="loading">加载中...</div>
            <ul class="list-group">
              <li class="list-group-item" v-for="f in friends" :key="f.userId">
                <div class="d-flex justify-content-between align-items-center">
                  <div>
                    <strong>{{ f.username }}</strong>
                    <div class="small text-muted">{{ f.email }}</div>
                    <div class="small text-muted">公钥ID: {{ f.publicKeyId }}</div>
                  </div>
                  <div class="d-flex gap-2">
                    <button class="btn btn-sm btn-outline-secondary" @click="openFriendDetail(f)">详情</button>
                    <button class="btn btn-sm btn-outline-danger" @click="onDeleteFriend(f.userId, f.username)" :disabled="isDeletingFriend">删除</button>
                  </div>
                </div>
              </li>
              <li v-if="!loading && friends.length === 0" class="list-group-item">暂无好友</li>
            </ul>
          </div>
        </div>
      </div>

      <div class="col-md-6">
        <div class="card mb-4">
          <div class="card-body">
            <h5>好友请求</h5>
            <ul class="list-group">
              <li v-for="r in requests" :key="r.id" class="list-group-item">
                <div class="d-flex justify-content-between align-items-center">
                  <div>
                    <strong>{{ r.fromUsername || r.fromEmail }}</strong>
                    <div class="small text-muted">{{ r.fromEmail }}</div>
                  </div>
                  <div>
                    <button class="btn btn-sm btn-success me-2" @click="onAccept(r.id)">同意</button>
                    <button class="btn btn-sm btn-danger" @click="onReject(r.id)">拒绝</button>
                  </div>
                </div>
              </li>
              <li v-if="!loading && requests.length === 0" class="list-group-item">暂无请求</li>
            </ul>
          </div>
        </div>
      </div>
    </div>

    <!-- 好友详情模态框 (彩色版) -->
    <div v-if="showDetailModal" class="modal-overlay" @contextmenu="handleModalContextMenu" @click="closeFriendDetail">
      <div class="modal-card" @click.stop>
        <div class="modal-header" style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);">
          <h5 class="modal-title text-white">好友详情</h5>
          <button type="button" class="btn-close btn-close-white" @click="closeFriendDetail"></button>
        </div>
        <div class="modal-body" v-if="selectedFriend">
          <!-- 头像、用户名、邮箱 -->
          <div class="text-center mb-4 pb-4 border-bottom">
            <div class="avatar-large mb-3" style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);">
              {{ selectedFriend.username.charAt(0).toUpperCase() }}
            </div>
            <h6 class="mb-1">{{ selectedFriend.username }}</h6>
            <p class="text-muted small">{{ selectedFriend.email }}</p>
          </div>

          <!-- 添加好友时间 -->
          <div class="mb-3">
            <label class="form-label"><i class="fas fa-calendar text-primary me-2"></i><strong>添加时间</strong></label>
            <p class="form-control-plaintext">{{ selectedFriend.createdAt ? new Date(selectedFriend.createdAt).toLocaleString("zh-CN") : "未知" }}</p>
          </div>

          <!-- Kyber KEM 公钥 -->
          <div class="mb-3">
            <label class="form-label"><i class="fas fa-key text-info me-2"></i><strong>Kyber 公钥（密钥封装）</strong></label>
            <div v-if="selectedFriend.kemPublicKey" class="form-control-plaintext text-break bg-light p-2 rounded" style="word-break: break-all; font-size: 0.75rem; max-height: 100px; overflow-y: auto;">
              {{ selectedFriend.kemPublicKey.substring(0, 200) }}...
            </div>
            <p v-else class="form-control-plaintext text-muted fst-italic">未生成或不可见</p>
          </div>

          <!-- Dilithium 签名公钥 -->
          <div class="mb-3">
            <label class="form-label"><i class="fas fa-signature text-success me-2"></i><strong>Dilithium 公钥（数字签名）</strong></label>
            <div v-if="selectedFriend.sigPublicKey" class="form-control-plaintext text-break bg-light p-2 rounded" style="word-break: break-all; font-size: 0.75rem; max-height: 100px; overflow-y: auto;">
              {{ selectedFriend.sigPublicKey.substring(0, 200) }}...
            </div>
            <p v-else class="form-control-plaintext text-muted fst-italic">未生成或不可见</p>
          </div>
        </div>
        <div class="modal-footer bg-light">
          <button type="button" class="btn btn-outline-danger" @click="onDeleteFriend(selectedFriend.userId, selectedFriend.username)" :disabled="isDeletingFriend">
            <i class="fas fa-trash me-1"></i>删除好友
          </button>
          <button type="button" class="btn btn-secondary" @click="closeFriendDetail">关闭</button>
          <small class="text-muted d-block w-100 text-center mt-2">💡 提示：右击鼠标或点击外部可快速关闭</small>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.friends-view {
  padding: 1rem;
}

.modal-overlay {
  position: fixed;
  left: 0;
  top: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1050;
}

.modal-card {
  background: white;
  border-radius: 0.75rem;
  width: 90%;
  max-width: 500px;
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.2);
  overflow: hidden;
}

.modal-header {
  padding: 1.5rem;
  display: flex;
  justify-content: space-between;
  align-items: center;
  color: white;
}

.modal-title {
  margin: 0;
  font-size: 1.25rem;
}

.modal-body {
  max-height: 60vh;
  overflow-y: auto;
  padding: 1.5rem;
}

.modal-footer {
  padding: 1rem;
  border-top: 1px solid #dee2e6;
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.btn-close-white {
  filter: brightness(0) invert(1);
}

.avatar-large {
  width: 80px;
  height: 80px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: white;
  font-weight: bold;
  font-size: 2rem;
  margin: 0 auto;
}
</style>
