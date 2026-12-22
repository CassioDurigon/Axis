export const AuthService = {
    forceLogout: () => {
        window.location.replace('../auth/login.php?msg=SessaoExpirada');
    }
};
