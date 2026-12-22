import { validateAdminConfiguration } from "./validate";

const errors = validateAdminConfiguration();

if (errors.length > 0) {
  console.error("Admin configuration validation failed:");

  errors.forEach((error) => {
    console.error(`- ${error}`);
  });

  throw new Error(
    "Admin configuration contains errors."
  );
}

console.log(
  "Admin configuration validation successful."
);