const authPanel = document.querySelector('#auth-panel');
const authForm = document.querySelector('#auth-form');
const authTitle = document.querySelector('#auth-title');
const authNickname = document.querySelector('#auth-nickname');
const authSubmit = document.querySelector('#auth-submit');
const authSwitch = document.querySelector('#auth-switch');
const authSession = document.querySelector('#auth-session');
const authUser = document.querySelector('#auth-user');
const authLogout = document.querySelector('#auth-logout');
const authStatus = document.querySelector('#auth-status');
const passwordField = authForm.elements.namedItem('password');
const nicknameField = authForm.elements.namedItem('nickname');
let registering = false;

function setRegistrationMode(enabled) {
    registering = enabled;
    authTitle.textContent = enabled ? '회원가입' : '로그인';
    authSubmit.textContent = authTitle.textContent;
    authSwitch.textContent = enabled ? '로그인으로 전환' : '회원가입으로 전환';
    authNickname.hidden = !enabled;
    nicknameField.disabled = !enabled;
    nicknameField.required = enabled;
    passwordField.autocomplete = enabled ? 'new-password' : 'current-password';
    passwordField.value = '';
}

function showSession(user) {
    setRegistrationMode(false);
    authTitle.textContent = user ? '계정' : '로그인';
    authForm.hidden = Boolean(user);
    authSession.hidden = !user;
    // [추가] e-캠퍼스 연동 계정인 경우 닉네임 옆에 연동 상태 표시
    authUser.textContent = user
        ? `${user.nickname}${user.isEcampus ? ' (e-캠퍼스 연동됨)' : ''}`
        : '';
    authPanel.hidden = false;
}

async function postAuth(action, data) {
    const response = await fetch(`/auth/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    });
    if (!response.ok) {
        authStatus.textContent = await response.text();
        return null;
    }
    return response.json();
}

authSwitch.addEventListener('click', () => {
    setRegistrationMode(!registering);
    authStatus.textContent = '';
});

authForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (authSubmit.disabled) return;
    const data = Object.fromEntries(new FormData(authForm));
    authSubmit.disabled = true;
    authSwitch.disabled = true;
    // [추가] 회원가입 및 로그인 시 크롤링 진행 상태 안내 문구 표시
    authStatus.textContent = registering
        ? '회원가입 및 e-캠퍼스 연동 확인 중입니다...'
        : '로그인 및 데이터 불러오는 중입니다...';
    try {
        const result = await postAuth(registering ? 'register' : 'login', data);
        if (!result) return;
        if (registering) {
            showSession(null);
            // [추가] e-캠퍼스 인증 성공 여부에 따른 가입 완료 메시지 분기
            authStatus.textContent = result.isEcampus
                ? 'e-캠퍼스 계정 인증 및 과제 크롤링 완료! 로그인해 주세요.'
                : '회원가입이 완료되었습니다. 로그인해 주세요.';
        } else {
            authForm.reset();
            showSession(result.user);
            await window.plannerAuth?.onLogin?.(result.user);
            authStatus.textContent = '로그인되었습니다.';
        }
    } catch {
        authStatus.textContent = '서버에 연결할 수 없습니다.';
    } finally {
        authSubmit.disabled = false;
        authSwitch.disabled = false;
    }
});


authLogout.addEventListener('click', async () => {
    authLogout.disabled = true;
    authStatus.textContent = '';
    try {
        await window.plannerAuth?.onBeforeLogout?.();
        await postAuth('logout', {});
    } catch {
    } finally {
        showSession(null);
        window.plannerAuth?.onLogout?.();
        authStatus.textContent = '로그아웃되었습니다.';
        authLogout.disabled = false;
    }
});

async function restoreSession() {
    try {
        const response = await fetch('/auth/me', { cache: 'no-store' });
        if (response.ok) {
            const user = (await response.json()).user;
            showSession(user);
            await window.plannerAuth?.onLogin?.(user);
        } else if (response.status === 401) {
            showSession(null);
            window.plannerAuth?.onLogout?.();
        }
    } catch {
        showSession(null);
        window.plannerAuth?.onLogout?.();
        authStatus.textContent = '로그인 상태를 확인할 수 없습니다.';
    }
}

restoreSession();
