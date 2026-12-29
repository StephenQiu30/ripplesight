import { CircleHelp } from "lucide-react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogDescription,
  DialogTrigger,
} from "./dialog";
import { Button } from "./button";
export function Help() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button aria-label="诊断说明" variant="ghost" size="icon">
          <CircleHelp />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>诊断说明</DialogTitle>
        <DialogDescription>
          展开检查项可查看检查范围和排查建议。服务正常仅表示探针响应成功，采集、推理和消息投递仍需单独验证。
        </DialogDescription>
      </DialogContent>
    </Dialog>
  );
}
