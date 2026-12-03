"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CaseForm } from "./CaseForm";
import { CaseUpload } from "./CaseUpload";
import { SamplePicker } from "./SamplePicker";

export function NewCaseDialog({ trigger }: { trigger?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger ?? <Button className="h-9">New case</Button>}</DialogTrigger>
      <DialogContent className="max-h-[88svh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>New case</DialogTitle>
          <DialogDescription>Load a synthetic sample, upload a case JSON file, or fill in the form.</DialogDescription>
        </DialogHeader>
        <Tabs defaultValue="sample">
          <TabsList>
            <TabsTrigger value="sample">Sample</TabsTrigger>
            <TabsTrigger value="upload">Upload</TabsTrigger>
            <TabsTrigger value="form">Form</TabsTrigger>
          </TabsList>
          <TabsContent value="sample" className="pt-3"><SamplePicker onDone={close} /></TabsContent>
          <TabsContent value="upload" className="pt-3"><CaseUpload onDone={close} /></TabsContent>
          <TabsContent value="form" className="pt-3"><CaseForm onDone={close} /></TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
