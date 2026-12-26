import HomeIcon from "@mui/icons-material/Home";
import LoginIcon from "@mui/icons-material/Login";
import PersonAddIcon from "@mui/icons-material/PersonAdd";
import PersonIcon from "@mui/icons-material/Person";
import VideoLibraryIcon from "@mui/icons-material/VideoLibrary";
import NewReleasesIcon from "@mui/icons-material/NewReleases";
import BarChartIcon from "@mui/icons-material/BarChart";

// Shared by the burger menu and the side menu on the home page. auth: true = logged in only, false = guests only,
// undefined = everyone.
const NAV_LINKS = [
  { title: "Home", link: "/", Icon: HomeIcon },
  { title: "Profile", link: "/profile", Icon: PersonIcon },
  { title: "My list", link: "/list", auth: true, Icon: VideoLibraryIcon },
  { title: "New releases", link: "/updates", auth: true, Icon: NewReleasesIcon },
  { title: "Statistics", link: "/stats", auth: true, Icon: BarChartIcon },
  { title: "Log in", link: "/login", auth: false, Icon: LoginIcon },
  { title: "Sign up", link: "/register", auth: false, Icon: PersonAddIcon },
];

export const getNavLinks = (isAuth) => NAV_LINKS.filter(({ auth }) => auth === undefined || auth === isAuth);
