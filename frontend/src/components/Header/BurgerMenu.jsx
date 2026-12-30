import React, { useState } from "react";
import { Box, SwipeableDrawer, Button, Avatar, Typography } from "@mui/material";
import { Link } from "react-router-dom";
import { useSelector } from "react-redux";

import { selectIsAuth } from "../../redux/slices/AuthSlice";
import useSwipeLeft from "../../hooks/useSwipeLeft";
import MainButton from "../Buttons/MainButton";
import SecondaryButton from "../Buttons/SecondaryButton";

import MenuIcon from "@mui/icons-material/Menu";
import LogoutIcon from "@mui/icons-material/Logout";
import { getNavLinks } from "./navLinks";



const BurgerMenu = ({ sx, onClickLogout, disabled = false }) => {
  const isAuth = useSelector(selectIsAuth);
  const { data } = useSelector((state) => state.auth);
  const [open, setOpen] = useState(false); // drawer

  const handleDrawerOpen = () => {
    setOpen(true);
  };

  const handleDrawerClose = () => {
    setOpen(false);
  };

  useSwipeLeft(handleDrawerOpen, !disabled && !open);

  return (
    <Box sx={{ display: "flex", ...sx }}>
      <Button
        onClick={handleDrawerOpen}
        disabled={disabled}
        sx={{
          alignSelf: "center",
          p: { xs: 1, sm: 2 },
          color: "text.main",
          display: "flex",
          justifyContent: "flex-end",
          "&.Mui-disabled": { color: "text.main", opacity: 0.5 },
        }}
      >
        <MenuIcon fontSize="large" />
      </Button>
      <SwipeableDrawer
        anchor="right"
        open={open}
        onOpen={handleDrawerOpen}
        onClose={handleDrawerClose}
        // Opening is handled by useSwipeLeft, the drawer itself only follows the finger when closing
        disableSwipeToOpen
        sx={{
          "& .MuiDrawer-paper": {
            boxSizing: "border-box",
            width: "min(80vw, 300px)",
            p: 2,
            minHeight: "100%",
            display: "flex",
            flexDirection: "column",
            gap: 3,
            bgcolor: "bg.second",
          },
        }}
      >
        {/* user */}
        {isAuth && (
          <Box
            component={Link}
            to="/profile"
            onClick={handleDrawerClose}
            sx={{
              display: "flex",
              alignItems: "flex-start",
              gap: 2,
              cursor: "pointer",
              borderRadius: 2,
              p: 1,
              transition: "background-color 0.15s",
              '@media (hover: hover) and (pointer: fine)': { "&:hover": { bgcolor: "bg.selected" } },
            }}
          >
            <Avatar
              src={data?.avatar}
              sx={{ width: { xs: 50, sm: 75 }, height: { xs: 50, sm: 75 } }}
            />
            <Typography
              sx={{
                display: "-webkit-box",
                wordWrap: "break-word",
                overflow: "hidden",
                WebkitBoxOrient: "vertical",
                WebkitLineClamp: 2,
                whiteSpace: "pre-line",
                fontSize: "24px",
                color: "text.main",
              }}
            >
              {data?.fullName}
            </Typography>
          </Box>
        )}

        {/* navigate */}
        <Box sx={{ flex: "1 1 auto", display: "flex", flexDirection: "column" }}>
          {getNavLinks(isAuth).map(({ title, link, Icon }) => (
            <Link key={title} to={link}>
              <SecondaryButton
                startIcon={<Icon />}
                fullWidth
                onClick={handleDrawerClose}
                sx={{ display: "flex", justifyContent: "flex-start" }}
              >
                {title}
              </SecondaryButton>
            </Link>
          ))}
          {isAuth && (
            <SecondaryButton
              startIcon={<LogoutIcon />}
              fullWidth
              onClick={() => {
                handleDrawerClose();
                onClickLogout();
              }}
              sx={{ display: "flex", justifyContent: "flex-start" }}
            >
              Log out
            </SecondaryButton>
          )}
        </Box>

        <MainButton fullWidth onClick={handleDrawerClose}>
          Close
        </MainButton>
      </SwipeableDrawer>
    </Box>
  );
};

export default BurgerMenu;
