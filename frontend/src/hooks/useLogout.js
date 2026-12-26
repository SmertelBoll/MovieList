import { useDispatch } from 'react-redux'
import { useNavigate } from 'react-router-dom'
import { alertConfirm } from '../alerts'
import { logout } from '../redux/slices/AuthSlice'

const useLogout = () => {
    const dispatch = useDispatch()
    const navigate = useNavigate()

    return () => alertConfirm('Are you sure?', () => {
        window.localStorage.removeItem(process.env.REACT_APP_TOKEN_KEY)
        dispatch(logout())
        navigate('/')
        window.location.reload()
    })
}

export default useLogout
