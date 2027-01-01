import { Box, Typography } from '@mui/material'
import { Link } from 'react-router-dom'
import MainButton from './Buttons/MainButton'

// children: why the page needs an account
function LoginRequired({ children }) {
    return (
        <Box sx={{ minHeight: 300, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2 }}>
            <Typography variant="h6" color="text.secondary" textAlign="center">{children}</Typography>
            <MainButton component={Link} to="/login">Log in</MainButton>
        </Box>
    )
}

export default LoginRequired
