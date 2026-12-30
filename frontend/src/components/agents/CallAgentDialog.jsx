import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { ArrowUpRight, LoaderCircle, PhoneCall } from 'lucide-react';
import { agentApi } from '@/api/client';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const countries = [
  { name: 'India', code: '+91', flag: '🇮🇳' },
  { name: 'United States / Canada', code: '+1', flag: '🇺🇸' },
  { name: 'United Kingdom', code: '+44', flag: '🇬🇧' },
  { name: 'Australia', code: '+61', flag: '🇦🇺' },
  { name: 'United Arab Emirates', code: '+971', flag: '🇦🇪' },
  { name: 'Singapore', code: '+65', flag: '🇸🇬' },
];

export function CallAgentDialog({ agentId, agentName, disabled }) {
  const [open, setOpen] = useState(false);
  const [countryCode, setCountryCode] = useState('+91');
  const [number, setNumber] = useState('');
  const call = useMutation({ mutationFn: (toNumber) => agentApi.call(agentId, toNumber) });
  const digits = number.replace(/\D/g, '');
  const toNumber = `${countryCode}${digits}`;
  const valid = /^[1-9]\d{6,14}$/.test(`${countryCode.slice(1)}${digits}`) && digits.length >= 6;

  function handleOpenChange(nextOpen) {
    setOpen(nextOpen);
    if (!nextOpen) call.reset();
  }

  return <Dialog open={open} onOpenChange={handleOpenChange}>
    <DialogTrigger asChild><Button disabled={disabled} variant="outline" className="h-11 rounded-full border-primary/25 bg-background px-5 shadow-lg"><PhoneCall />Call agent</Button></DialogTrigger>
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <div className="mb-2 grid size-11 place-items-center rounded-xl bg-primary/10 text-primary"><PhoneCall className="size-5" /></div>
        <DialogTitle>Call with {agentName || 'agent'}</DialogTitle>
        <DialogDescription>Place an outbound call from your Twilio number. The agent will join when you answer.</DialogDescription>
      </DialogHeader>
      <div className="space-y-2 py-2">
        <Label htmlFor="call-number">Phone number</Label>
        <div className="flex gap-2">
          <Select value={countryCode} onValueChange={setCountryCode}>
            <SelectTrigger aria-label="Country code" className="h-10 w-30 shrink-0"><SelectValue /></SelectTrigger>
            <SelectContent>{countries.map((country) => <SelectItem key={country.code} value={country.code}>{country.flag} {country.code} · {country.name}</SelectItem>)}</SelectContent>
          </Select>
          <Input id="call-number" type="tel" inputMode="tel" autoComplete="tel-national" placeholder="98765 43210" className="h-10 flex-1" value={number} onChange={(event) => setNumber(event.target.value.replace(/[^\d\s()-]/g, ''))} />
        </div>
        <p className="text-xs text-muted-foreground">Destination: <span className="font-mono text-foreground">{toNumber}</span></p>
      </div>
      {call.isError && <p role="alert" className="rounded-lg border border-destructive/25 bg-destructive/5 p-3 text-sm text-destructive">{call.error.message}</p>}
      {call.isSuccess && <div role="status" className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm"><p className="font-medium">Call requested</p><p className="mt-1 text-muted-foreground">Answer your phone to start talking. Twilio status: {call.data.data?.status || 'queued'}.</p><p className="mt-2 break-all font-mono text-xs text-muted-foreground">{call.data.data?.call_sid}</p></div>}
      <DialogFooter><Button variant="outline" onClick={() => handleOpenChange(false)}>{call.isSuccess ? 'Done' : 'Cancel'}</Button><Button disabled={!valid || call.isPending || call.isSuccess} onClick={() => call.mutate(toNumber)}>{call.isPending ? <LoaderCircle className="animate-spin" /> : <ArrowUpRight />}{call.isPending ? 'Calling…' : 'Place call'}</Button></DialogFooter>
    </DialogContent>
  </Dialog>;
}
