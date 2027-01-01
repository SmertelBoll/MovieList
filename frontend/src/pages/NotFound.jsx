import React from "react";
import { Typography } from "@mui/material";
import { Link } from "react-router-dom";
import MainButton from "../components/Buttons/MainButton";
import ContainerCustom from "../components/_customMUI/ContainerCustom";

function NotFound() {
  return (
    <ContainerCustom sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 3, mt: "20vh" }}>
      <Typography variant="h2" color="text.main" textAlign="center">
        Ooops, page not found...
      </Typography>
      <MainButton component={Link} to="/">Go to the home page</MainButton>
    </ContainerCustom>
  );
}

export default NotFound;
