"use client";

import { Locale } from "@churchapps/apphelper";
import { SermonElement } from "@churchapps/apphelper/website";
import { ConfigurationInterface } from "@/helpers/ConfigHelper";
import { Container } from "@mui/material";


type Props = {
  config?: ConfigurationInterface;
  title: string;
};

export function SermonsPage(props:Props) {

  return (
    <Container>
      <h1 style={{ textAlign: "center" }}>{Locale.label("pageSlug.sermons", props.title)}</h1>
      <SermonElement key={"sermons"} churchId={props.config?.church?.id || ""} appearance={props.config?.appearance} />
    </Container>
  );
}
