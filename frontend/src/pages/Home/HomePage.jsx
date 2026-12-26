import { Box } from '@mui/material'
import GeneralItemList from '../../components/GereralItemList/GeneralItemList'
import SideNav from '../../components/SideNav'

function HomePage() {
  return (
    <Box sx={{ display: "flex", gap: 3, width: "100%" }}>
      <SideNav />

      {/* Without minWidth a flex child won't let the list shrink and the page overflows sideways. */}
      <Box sx={{ flexGrow: 1, minWidth: 0 }}>
        <GeneralItemList
          dbType="tmdb"
          urlParams={false}
          isPreperedData={false}
          preperedData={false}
          pageType="home"
          pageTitle="Here can be your advertisement"
          isSearch={true}
          isSort={true}
        />
      </Box>
    </Box>
  )
}

export default HomePage
