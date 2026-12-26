import { Box, ButtonBase, Typography } from '@mui/material'
import { Link, useLocation } from 'react-router-dom'
import { useSelector } from 'react-redux'
import LogoutIcon from '@mui/icons-material/Logout'
import useLogout from '../hooks/useLogout'
import { selectIsAuth } from '../redux/slices/AuthSlice'
import { getNavLinks } from './Header/navLinks'

const itemSx = (active) => ({
    width: '100%',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 0.5,
    px: 0.5,
    py: 1.5,
    borderRadius: 2,
    bgcolor: active ? 'yellow.main' : 'transparent',
    color: active ? 'yellow.contrastText' : 'text.main',
    transition: 'background-color 0.15s, color 0.15s',
    '@media (hover: hover) and (pointer: fine)': {
        '&:hover': { bgcolor: active ? 'yellow.dark' : 'yellow.main', color: 'yellow.contrastText' },
    },
})

const labelSx = { color: 'inherit', textAlign: 'center', lineHeight: 1.2 }

// Narrow desktop menu on the home page: the burger menu's links, one click away.
function SideNav() {
    const isAuth = useSelector(selectIsAuth)
    const { pathname } = useLocation()
    const onLogout = useLogout()

    return (
        <Box
            component="nav"
            aria-label="Side menu"
            bgcolor="bg.second"
            sx={{
                display: { xs: 'none', md: 'flex' },
                flexDirection: 'column',
                gap: 0.5,
                flexShrink: 0,
                width: 96,
                boxSizing: 'border-box',
                p: 1,
                borderRadius: 2,
                alignSelf: 'flex-start',
                position: 'sticky',
                top: (theme) => `calc(var(--header-height, 80px) + ${theme.spacing(2)})`,
            }}
        >
            {getNavLinks(isAuth).map(({ title, link, Icon }) => (
                <ButtonBase
                    key={title}
                    component={Link}
                    to={link}
                    aria-current={pathname === link ? 'page' : undefined}
                    sx={itemSx(pathname === link)}
                >
                    <Icon sx={{ fontSize: 32 }} />
                    <Typography variant="caption" sx={labelSx}>{title}</Typography>
                </ButtonBase>
            ))}
            {isAuth && (
                <ButtonBase onClick={onLogout} sx={itemSx(false)}>
                    <LogoutIcon sx={{ fontSize: 32 }} />
                    <Typography variant="caption" sx={labelSx}>Log out</Typography>
                </ButtonBase>
            )}
        </Box>
    )
}

export default SideNav
