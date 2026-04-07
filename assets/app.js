(() => {
  const STORAGE_KEY = "pulseboard_state_v1";
  const SESSION_KEY = "pulseboard_session_v1";

  const state = {
    users: [],
    posts: [],
    accessRequests: []
  };

  let currentUserId = null;
  let activeTab = "feed";
  let selectedTag = "";
  let sortMode = "newest";
  let editModal = null;
  let noticeTimer = null;

  const els = {
    loginForm: document.getElementById("loginForm"),
    registerForm: document.getElementById("registerForm"),
    sessionInfo: document.getElementById("sessionInfo"),
    sessionUsername: document.getElementById("sessionUsername"),
    logoutBtn: document.getElementById("logoutBtn"),
    statusBar: document.getElementById("statusBar"),
    usersList: document.getElementById("usersList"),
    incomingRequestsCard: document.getElementById("incomingRequestsCard"),
    incomingRequests: document.getElementById("incomingRequests"),
    createPostSection: document.getElementById("createPostSection"),
    createPostForm: document.getElementById("createPostForm"),
    tagFilter: document.getElementById("tagFilter"),
    sortSelect: document.getElementById("sortSelect"),
    feedHint: document.getElementById("feedHint"),
    postList: document.getElementById("postList"),
    tabButtons: Array.from(document.querySelectorAll("[data-tab]")),
    editPostForm: document.getElementById("editPostForm"),
    editModalElement: document.getElementById("editModal")
  };

  function uid(prefix) {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return `${prefix}_${window.crypto.randomUUID()}`;
    }
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function now() {
    return new Date().toISOString();
  }

  function formatDate(dateString) {
    const date = new Date(dateString);
    if (Number.isNaN(date.getTime())) {
      return "дата неизвестна";
    }
    return date.toLocaleString("ru-RU", {
      dateStyle: "medium",
      timeStyle: "short"
    });
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function parseTags(rawTags) {
    return Array.from(
      new Set(
        String(rawTags || "")
          .split(",")
          .map((tag) => tag.trim().toLowerCase())
          .filter(Boolean)
      )
    );
  }

  function notify(message, type = "success") {
    if (!els.statusBar) {
      return;
    }

    clearTimeout(noticeTimer);
    els.statusBar.className = `alert alert-${type}`;
    els.statusBar.textContent = message;
    noticeTimer = window.setTimeout(() => {
      els.statusBar.className = "alert d-none";
      els.statusBar.textContent = "";
    }, 4200);
  }

  function loadState() {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return;
    }

    try {
      const parsed = JSON.parse(raw);
      state.users = Array.isArray(parsed.users) ? parsed.users : [];
      state.posts = Array.isArray(parsed.posts) ? parsed.posts : [];
      state.accessRequests = Array.isArray(parsed.accessRequests) ? parsed.accessRequests : [];
    } catch (_error) {
      state.users = [];
      state.posts = [];
      state.accessRequests = [];
      notify("Поврежденное хранилище было сброшено.", "warning");
    }
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function loadSession() {
    const value = localStorage.getItem(SESSION_KEY);
    currentUserId = value || null;
  }

  function saveSession() {
    if (currentUserId) {
      localStorage.setItem(SESSION_KEY, currentUserId);
    } else {
      localStorage.removeItem(SESSION_KEY);
    }
  }

  function getUserById(userId) {
    return state.users.find((user) => user.id === userId) || null;
  }

  function getCurrentUser() {
    return currentUserId ? getUserById(currentUserId) : null;
  }

  function getPostById(postId) {
    return state.posts.find((post) => post.id === postId) || null;
  }

  function findRequest(postId, requesterId) {
    return state.accessRequests.find(
      (request) => request.postId === postId && request.requesterId === requesterId
    ) || null;
  }

  function isFollowing(viewerId, authorId) {
    const viewer = getUserById(viewerId);
    return Boolean(viewer && Array.isArray(viewer.following) && viewer.following.includes(authorId));
  }

  function hasApprovedAccess(postId, viewerId) {
    const req = findRequest(postId, viewerId);
    return Boolean(req && req.status === "approved");
  }

  function canViewPost(post, viewerId = currentUserId) {
    if (!post) {
      return false;
    }

    if (post.visibility === "public") {
      return true;
    }

    if (!viewerId) {
      return false;
    }

    if (post.authorId === viewerId) {
      return true;
    }

    if (post.visibility === "followers") {
      return isFollowing(viewerId, post.authorId);
    }

    if (post.visibility === "request") {
      return hasApprovedAccess(post.id, viewerId);
    }

    return false;
  }

  function normalizeState() {
    const userIds = new Set(state.users.map((user) => user.id));

    state.users = state.users.map((user) => ({
      ...user,
      following: Array.from(new Set((user.following || []).filter((id) => id !== user.id && userIds.has(id))))
    }));

    state.posts = state.posts
      .filter((post) => userIds.has(post.authorId))
      .map((post) => ({
        ...post,
        tags: Array.from(new Set((post.tags || []).filter(Boolean))),
        comments: (post.comments || []).filter((comment) => userIds.has(comment.authorId))
      }));

    const postIds = new Set(state.posts.map((post) => post.id));
    state.accessRequests = state.accessRequests.filter(
      (request) => postIds.has(request.postId) && userIds.has(request.requesterId)
    );

    if (currentUserId && !userIds.has(currentUserId)) {
      currentUserId = null;
    }

    saveState();
    saveSession();
  }

  function seedIfEmpty() {
    if (state.users.length > 0) {
      return;
    }

    const aliceId = uid("user");
    const bobId = uid("user");
    const carolId = uid("user");

    const users = [
      {
        id: aliceId,
        username: "alice",
        password: "1234",
        following: [bobId],
        createdAt: now()
      },
      {
        id: bobId,
        username: "bob",
        password: "1234",
        following: [aliceId, carolId],
        createdAt: now()
      },
      {
        id: carolId,
        username: "carol",
        password: "1234",
        following: [],
        createdAt: now()
      }
    ];

    const posts = [
      {
        id: uid("post"),
        authorId: bobId,
        title: "Добро пожаловать в PulseBoard",
        content: "Это публичный пост. Его видят все пользователи, даже без авторизации.",
        tags: ["новости", "welcome"],
        visibility: "public",
        comments: [],
        createdAt: now(),
        updatedAt: now()
      },
      {
        id: uid("post"),
        authorId: aliceId,
        title: "Внутренний дайджест",
        content: "Пост для подписчиков: если вы подписаны на автора, он отобразится в вашей ленте.",
        tags: ["дайджест", "team"],
        visibility: "followers",
        comments: [],
        createdAt: now(),
        updatedAt: now()
      },
      {
        id: uid("post"),
        authorId: carolId,
        title: "Черновик по запросу",
        content: "Доступ к этому посту выдается автором после подтверждения запроса.",
        tags: ["черновик", "request"],
        visibility: "request",
        comments: [],
        createdAt: now(),
        updatedAt: now()
      }
    ];

    state.users = users;
    state.posts = posts;
    state.accessRequests = [];
    saveState();
  }

  function registerUser(username, password) {
    const normalized = username.trim().toLowerCase();
    if (normalized.length < 3) {
      return { ok: false, message: "Логин должен содержать минимум 3 символа." };
    }

    if (password.length < 4) {
      return { ok: false, message: "Пароль должен содержать минимум 4 символа." };
    }

    const exists = state.users.some((user) => user.username.toLowerCase() === normalized);
    if (exists) {
      return { ok: false, message: "Пользователь с таким логином уже существует." };
    }

    const newUser = {
      id: uid("user"),
      username: normalized,
      password,
      following: [],
      createdAt: now()
    };

    state.users.push(newUser);
    currentUserId = newUser.id;
    saveState();
    saveSession();
    return { ok: true, message: "Регистрация выполнена." };
  }

  function loginUser(username, password) {
    const normalized = username.trim().toLowerCase();
    const user = state.users.find(
      (item) => item.username.toLowerCase() === normalized && item.password === password
    );

    if (!user) {
      return { ok: false, message: "Неверный логин или пароль." };
    }

    currentUserId = user.id;
    saveSession();
    return { ok: true, message: `Вход выполнен: ${user.username}` };
  }

  function logoutUser() {
    currentUserId = null;
    saveSession();
  }

  function getFeedPosts() {
    const user = getCurrentUser();
    if (!user) {
      return [];
    }
    const allowedAuthors = new Set([user.id, ...(user.following || [])]);
    return state.posts.filter((post) => allowedAuthors.has(post.authorId));
  }

  function getPublicPosts() {
    return state.posts.filter((post) => post.visibility === "public");
  }

  function getBaseTabPosts() {
    return activeTab === "feed" ? getFeedPosts() : getPublicPosts();
  }

  function sortPosts(posts) {
    const list = [...posts];

    if (sortMode === "oldest") {
      list.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
      return list;
    }

    if (sortMode === "tag") {
      list.sort((a, b) => {
        const left = (a.tags && a.tags[0]) || "яяяя";
        const right = (b.tags && b.tags[0]) || "яяяя";
        return left.localeCompare(right, "ru");
      });
      return list;
    }

    list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    return list;
  }

  function visiblePostsForCurrentTab() {
    const base = getBaseTabPosts();
    const filtered = selectedTag
      ? base.filter((post) => (post.tags || []).includes(selectedTag))
      : base;
    return sortPosts(filtered);
  }

  function renderAuth() {
    const user = getCurrentUser();
    const isLogged = Boolean(user);

    els.loginForm.classList.toggle("d-none", isLogged);
    els.registerForm.classList.toggle("d-none", isLogged);
    els.sessionInfo.classList.toggle("d-none", !isLogged);
    els.sessionInfo.classList.toggle("d-flex", isLogged);
    els.createPostSection.classList.toggle("d-none", !isLogged);

    if (isLogged) {
      els.sessionUsername.textContent = user.username;
    } else {
      els.sessionUsername.textContent = "";
    }

    els.feedHint.textContent = isLogged
      ? "Лента подписок показывает ваши посты и посты авторов, на которых вы подписаны."
      : "Войдите в систему, чтобы увидеть персональную ленту и управлять контентом.";
  }

  function renderUsers() {
    const me = getCurrentUser();
    if (!me) {
      els.usersList.innerHTML = "<p class=\"small text-muted mb-0\">Для подписки выполните вход.</p>";
      return;
    }

    const others = state.users
      .filter((user) => user.id !== me.id)
      .sort((a, b) => a.username.localeCompare(b.username, "ru"));

    if (others.length === 0) {
      els.usersList.innerHTML = "<p class=\"small text-muted mb-0\">Пока нет других пользователей.</p>";
      return;
    }

    els.usersList.innerHTML = others
      .map((user) => {
        const followed = (me.following || []).includes(user.id);
        const followersCount = state.users.filter((item) => (item.following || []).includes(user.id)).length;
        return `
          <article class="user-item">
            <div class="d-flex justify-content-between align-items-start gap-2">
              <div>
                <div class="fw-semibold">@${escapeHtml(user.username)}</div>
                <small class="text-muted">Подписчиков: ${followersCount}</small>
              </div>
              <button class="btn btn-sm ${followed ? "btn-outline-secondary" : "btn-brand"}" data-action="toggle-follow" data-user-id="${user.id}" type="button">
                ${followed ? "Отписаться" : "Подписаться"}
              </button>
            </div>
          </article>
        `;
      })
      .join("");
  }

  function renderIncomingRequests() {
    const me = getCurrentUser();

    if (!me) {
      els.incomingRequestsCard.classList.add("d-none");
      return;
    }

    const myPostIds = new Set(state.posts.filter((post) => post.authorId === me.id).map((post) => post.id));
    const pendingRequests = state.accessRequests.filter(
      (request) => request.status === "pending" && myPostIds.has(request.postId)
    );

    els.incomingRequestsCard.classList.remove("d-none");

    if (pendingRequests.length === 0) {
      els.incomingRequests.innerHTML = "<p class=\"small text-muted mb-0\">Нет ожидающих запросов.</p>";
      return;
    }

    els.incomingRequests.innerHTML = pendingRequests
      .map((request) => {
        const requester = getUserById(request.requesterId);
        const post = getPostById(request.postId);
        if (!requester || !post) {
          return "";
        }
        return `
          <article class="request-item">
            <div class="fw-semibold mb-1">@${escapeHtml(requester.username)}</div>
            <div class="small text-muted mb-2">Запрос к посту: ${escapeHtml(post.title)}</div>
            <div class="d-flex gap-2">
              <button class="btn btn-sm btn-brand" data-action="approve-request" data-request-id="${request.id}" type="button">Разрешить</button>
              <button class="btn btn-sm btn-outline-danger" data-action="deny-request" data-request-id="${request.id}" type="button">Отклонить</button>
            </div>
          </article>
        `;
      })
      .join("");
  }

  function renderTagFilter() {
    const basePosts = getBaseTabPosts();
    const tags = Array.from(
      new Set(basePosts.flatMap((post) => post.tags || []).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b, "ru"));

    if (selectedTag && !tags.includes(selectedTag)) {
      selectedTag = "";
    }

    const options = [`<option value="">Все теги</option>`]
      .concat(tags.map((tag) => `<option value="${escapeHtml(tag)}">#${escapeHtml(tag)}</option>`))
      .join("");

    els.tagFilter.innerHTML = options;
    els.tagFilter.value = selectedTag;
  }

  function renderPostActions(post) {
    const user = getCurrentUser();
    if (!user || post.authorId !== user.id) {
      return "";
    }

    return `
      <div class="d-flex gap-2">
        <button class="btn btn-sm btn-outline-primary" data-action="edit-post" data-post-id="${post.id}" type="button">Редактировать</button>
        <button class="btn btn-sm btn-outline-danger" data-action="delete-post" data-post-id="${post.id}" type="button">Удалить</button>
      </div>
    `;
  }

  function renderComments(post, isAccessible) {
    if (!isAccessible) {
      return "";
    }

    const comments = post.comments || [];
    const commentsHtml = comments.length
      ? comments
          .map((comment) => {
            const author = getUserById(comment.authorId);
            const name = author ? author.username : "unknown";
            return `
              <div class="comment-item small">
                <strong>@${escapeHtml(name)}</strong>: ${escapeHtml(comment.text)}
                <div class="text-muted">${formatDate(comment.createdAt)}</div>
              </div>
            `;
          })
          .join("")
      : "<div class=\"small text-muted\">Комментариев пока нет.</div>";

    const user = getCurrentUser();
    const addCommentForm = user
      ? `
        <form class="comment-form mt-2" data-post-id="${post.id}">
          <div class="input-group input-group-sm">
            <input class="form-control" name="commentText" maxlength="300" placeholder="Добавить комментарий" required />
            <button class="btn btn-outline-brand" type="submit">Отправить</button>
          </div>
        </form>
      `
      : "<div class=\"small text-muted mt-2\">Войдите, чтобы комментировать посты.</div>";

    return `
      <div class="comments">
        <h3 class="h6 mb-2">Комментарии</h3>
        ${commentsHtml}
        ${addCommentForm}
      </div>
    `;
  }

  function renderLockedContent(post) {
    if (post.visibility !== "request") {
      return "<div class=\"locked-panel\">Пост недоступен по текущим правам доступа.</div>";
    }

    const user = getCurrentUser();
    if (!user) {
      return "<div class=\"locked-panel\">Пост только по запросу. Авторизуйтесь, чтобы отправить запрос.</div>";
    }

    const existing = findRequest(post.id, user.id);
    if (!existing) {
      return `
        <div class="locked-panel">
          Пост скрыт. Отправьте автору запрос на просмотр.
          <div class="mt-2">
            <button class="btn btn-sm btn-brand" data-action="request-access" data-post-id="${post.id}" type="button">Запросить доступ</button>
          </div>
        </div>
      `;
    }

    if (existing.status === "pending") {
      return "<div class=\"locked-panel\">Запрос отправлен. Ожидайте подтверждения автора.</div>";
    }

    if (existing.status === "rejected") {
      return `
        <div class="locked-panel">
          Автор отклонил предыдущий запрос.
          <div class="mt-2">
            <button class="btn btn-sm btn-outline-brand" data-action="request-access" data-post-id="${post.id}" type="button">Отправить повторно</button>
          </div>
        </div>
      `;
    }

    return "<div class=\"locked-panel\">Ожидается обновление прав доступа.</div>";
  }

  function renderPosts() {
    const posts = visiblePostsForCurrentTab();

    if (posts.length === 0) {
      els.postList.innerHTML =
        "<article class=\"post-card\"><div class=\"post-body text-muted\">Постов для выбранного режима пока нет.</div></article>";
      return;
    }

    els.postList.innerHTML = posts
      .map((post) => {
        const author = getUserById(post.authorId);
        const canRead = canViewPost(post, currentUserId);
        const tagsHtml = (post.tags || []).length
          ? (post.tags || []).map((tag) => `<span class=\"tag-badge\">#${escapeHtml(tag)}</span>`).join(" ")
          : "<span class=\"small text-muted\">без тегов</span>";

        const contentBlock = canRead
          ? `<p class=\"post-content mb-0\">${escapeHtml(post.content)}</p>`
          : renderLockedContent(post);

        return `
          <article class="post-card reveal">
            <header class="post-head d-flex justify-content-between align-items-start gap-2">
              <div>
                <h2 class="h5 mb-1">${escapeHtml(post.title)}</h2>
                <div class="small text-muted">
                  @${escapeHtml(author ? author.username : "unknown")} • ${formatDate(post.createdAt)}
                </div>
              </div>
              ${renderPostActions(post)}
            </header>
            <div class="post-body">
              ${contentBlock}
              <div class="mt-3 d-flex flex-wrap gap-2">${tagsHtml}</div>
              ${renderComments(post, canRead)}
            </div>
          </article>
        `;
      })
      .join("");
  }

  function renderAll() {
    renderAuth();
    renderUsers();
    renderIncomingRequests();
    renderTagFilter();
    renderPosts();

    els.tabButtons.forEach((button) => {
      button.classList.toggle("active", button.dataset.tab === activeTab);
    });
  }

  function handleRegister(event) {
    event.preventDefault();
    const formData = new FormData(els.registerForm);
    const username = String(formData.get("username") || "").trim();
    const password = String(formData.get("password") || "").trim();

    const result = registerUser(username, password);
    notify(result.message, result.ok ? "success" : "warning");

    if (result.ok) {
      els.registerForm.reset();
      renderAll();
    }
  }

  function handleLogin(event) {
    event.preventDefault();
    const formData = new FormData(els.loginForm);
    const username = String(formData.get("username") || "").trim();
    const password = String(formData.get("password") || "").trim();

    const result = loginUser(username, password);
    notify(result.message, result.ok ? "success" : "warning");

    if (result.ok) {
      els.loginForm.reset();
      renderAll();
    }
  }

  function handleCreatePost(event) {
    event.preventDefault();
    const user = getCurrentUser();
    if (!user) {
      notify("Сначала войдите в систему.", "warning");
      return;
    }

    const formData = new FormData(els.createPostForm);
    const title = String(formData.get("title") || "").trim();
    const content = String(formData.get("content") || "").trim();
    const visibility = String(formData.get("visibility") || "public");
    const tags = parseTags(formData.get("tags"));

    if (!title || !content) {
      notify("Заполните заголовок и текст поста.", "warning");
      return;
    }

    state.posts.push({
      id: uid("post"),
      authorId: user.id,
      title,
      content,
      tags,
      visibility,
      comments: [],
      createdAt: now(),
      updatedAt: now()
    });

    saveState();
    els.createPostForm.reset();
    notify("Пост опубликован.");
    renderAll();
  }

  function toggleFollow(targetUserId) {
    const me = getCurrentUser();
    if (!me) {
      notify("Требуется авторизация.", "warning");
      return;
    }

    if (me.id === targetUserId) {
      notify("Нельзя подписаться на самого себя.", "warning");
      return;
    }

    const following = new Set(me.following || []);
    if (following.has(targetUserId)) {
      following.delete(targetUserId);
      notify("Вы отписались от пользователя.", "info");
    } else {
      following.add(targetUserId);
      notify("Подписка оформлена.");
    }

    me.following = Array.from(following);
    saveState();
    renderAll();
  }

  function requestAccess(postId) {
    const user = getCurrentUser();
    if (!user) {
      notify("Сначала войдите в систему.", "warning");
      return;
    }

    const post = getPostById(postId);
    if (!post) {
      notify("Пост не найден.", "warning");
      return;
    }

    if (post.authorId === user.id) {
      notify("Вы автор этого поста, запрос не нужен.", "info");
      return;
    }

    const existing = findRequest(postId, user.id);
    if (existing && existing.status === "pending") {
      notify("Запрос уже отправлен и ожидает подтверждения.", "info");
      return;
    }

    if (existing && existing.status === "approved") {
      notify("Доступ уже выдан.", "info");
      return;
    }

    if (existing && existing.status === "rejected") {
      existing.status = "pending";
      existing.updatedAt = now();
      saveState();
      notify("Повторный запрос отправлен.");
      renderAll();
      return;
    }

    state.accessRequests.push({
      id: uid("req"),
      postId,
      requesterId: user.id,
      status: "pending",
      createdAt: now(),
      updatedAt: now()
    });

    saveState();
    notify("Запрос на доступ отправлен.");
    renderAll();
  }

  function updateRequestStatus(requestId, status) {
    const me = getCurrentUser();
    if (!me) {
      notify("Требуется авторизация.", "warning");
      return;
    }

    const request = state.accessRequests.find((item) => item.id === requestId);
    if (!request) {
      notify("Запрос не найден.", "warning");
      return;
    }

    const post = getPostById(request.postId);
    if (!post || post.authorId !== me.id) {
      notify("Недостаточно прав для изменения запроса.", "danger");
      return;
    }

    request.status = status;
    request.updatedAt = now();
    saveState();

    notify(status === "approved" ? "Доступ предоставлен." : "Запрос отклонен.", "info");
    renderAll();
  }

  function deletePost(postId) {
    const me = getCurrentUser();
    if (!me) {
      notify("Требуется авторизация.", "warning");
      return;
    }

    const index = state.posts.findIndex((post) => post.id === postId);
    if (index === -1) {
      notify("Пост не найден.", "warning");
      return;
    }

    if (state.posts[index].authorId !== me.id) {
      notify("Удаление доступно только автору.", "danger");
      return;
    }

    state.posts.splice(index, 1);
    state.accessRequests = state.accessRequests.filter((request) => request.postId !== postId);
    saveState();
    notify("Пост удален.", "info");
    renderAll();
  }

  function openEditModal(postId) {
    const me = getCurrentUser();
    const post = getPostById(postId);

    if (!me || !post || post.authorId !== me.id) {
      notify("Недостаточно прав для редактирования.", "danger");
      return;
    }

    els.editPostForm.elements.postId.value = post.id;
    els.editPostForm.elements.title.value = post.title;
    els.editPostForm.elements.content.value = post.content;
    els.editPostForm.elements.tags.value = (post.tags || []).join(", ");
    els.editPostForm.elements.visibility.value = post.visibility;
    editModal.show();
  }

  function handleEditSubmit(event) {
    event.preventDefault();
    const me = getCurrentUser();
    if (!me) {
      notify("Требуется авторизация.", "warning");
      return;
    }

    const formData = new FormData(els.editPostForm);
    const postId = String(formData.get("postId") || "");
    const post = getPostById(postId);
    if (!post || post.authorId !== me.id) {
      notify("Пост не найден или недоступен для редактирования.", "danger");
      return;
    }

    const title = String(formData.get("title") || "").trim();
    const content = String(formData.get("content") || "").trim();
    const tags = parseTags(formData.get("tags"));
    const visibility = String(formData.get("visibility") || "public");

    if (!title || !content) {
      notify("Заполните заголовок и текст поста.", "warning");
      return;
    }

    post.title = title;
    post.content = content;
    post.tags = tags;
    post.visibility = visibility;
    post.updatedAt = now();

    saveState();
    editModal.hide();
    notify("Пост обновлен.");
    renderAll();
  }

  function addComment(postId, text) {
    const me = getCurrentUser();
    if (!me) {
      notify("Требуется авторизация.", "warning");
      return;
    }

    const post = getPostById(postId);
    if (!post) {
      notify("Пост не найден.", "warning");
      return;
    }

    if (!canViewPost(post, me.id)) {
      notify("У вас нет доступа к этому посту.", "danger");
      return;
    }

    const cleanText = text.trim();
    if (!cleanText) {
      notify("Комментарий не может быть пустым.", "warning");
      return;
    }

    post.comments = post.comments || [];
    post.comments.push({
      id: uid("cmt"),
      authorId: me.id,
      text: cleanText,
      createdAt: now()
    });

    saveState();
    renderAll();
  }

  function handleUsersClick(event) {
    const button = event.target.closest("[data-action='toggle-follow']");
    if (!button) {
      return;
    }
    toggleFollow(button.dataset.userId);
  }

  function handleIncomingRequestsClick(event) {
    const actionButton = event.target.closest("[data-action]");
    if (!actionButton) {
      return;
    }

    if (actionButton.dataset.action === "approve-request") {
      updateRequestStatus(actionButton.dataset.requestId, "approved");
      return;
    }

    if (actionButton.dataset.action === "deny-request") {
      updateRequestStatus(actionButton.dataset.requestId, "rejected");
    }
  }

  function handlePostClick(event) {
    const actionButton = event.target.closest("[data-action]");
    if (!actionButton) {
      return;
    }

    const postId = actionButton.dataset.postId;
    const action = actionButton.dataset.action;

    if (action === "request-access") {
      requestAccess(postId);
      return;
    }

    if (action === "delete-post") {
      deletePost(postId);
      return;
    }

    if (action === "edit-post") {
      openEditModal(postId);
    }
  }

  function handlePostSubmit(event) {
    const commentForm = event.target.closest(".comment-form");
    if (!commentForm) {
      return;
    }

    event.preventDefault();
    const postId = commentForm.dataset.postId;
    const input = commentForm.querySelector("input[name='commentText']");
    if (!input) {
      return;
    }

    addComment(postId, input.value);
  }

  function initListeners() {
    els.registerForm.addEventListener("submit", handleRegister);
    els.loginForm.addEventListener("submit", handleLogin);
    els.logoutBtn.addEventListener("click", () => {
      logoutUser();
      notify("Сеанс завершен.", "info");
      renderAll();
    });

    els.createPostForm.addEventListener("submit", handleCreatePost);
    els.usersList.addEventListener("click", handleUsersClick);
    els.incomingRequests.addEventListener("click", handleIncomingRequestsClick);
    els.postList.addEventListener("click", handlePostClick);
    els.postList.addEventListener("submit", handlePostSubmit);
    els.editPostForm.addEventListener("submit", handleEditSubmit);

    els.tabButtons.forEach((button) => {
      button.addEventListener("click", () => {
        activeTab = button.dataset.tab;
        renderAll();
      });
    });

    els.tagFilter.addEventListener("change", (event) => {
      selectedTag = event.target.value || "";
      renderPosts();
    });

    els.sortSelect.addEventListener("change", (event) => {
      sortMode = event.target.value || "newest";
      renderPosts();
    });
  }

  function init() {
    loadState();
    loadSession();
    seedIfEmpty();
    normalizeState();

    editModal = new bootstrap.Modal(els.editModalElement);

    initListeners();
    renderAll();
  }

  init();
})();
