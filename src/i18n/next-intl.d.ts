import type ru from "./messages/ru";

declare module "next-intl" {
  interface AppConfig {
    Messages: typeof ru;
  }
}
