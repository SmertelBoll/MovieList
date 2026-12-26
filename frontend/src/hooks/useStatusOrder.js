import { useSelector } from 'react-redux'
import { getStatusOrder } from '../utils/status'

const useStatusOrder = () => useSelector((state) => getStatusOrder(state.auth.data))

export default useStatusOrder
