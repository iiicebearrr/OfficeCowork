import { verifyOfficeCli } from "@/src/lib/import/officecli";

verifyOfficeCli()
  .then((version) => {
    console.log(`officecli ${version}`);
  })
  .catch((error: Error) => {
    console.error(error.message);
    process.exit(1);
  });
