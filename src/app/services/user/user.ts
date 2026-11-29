import { Injectable, signal } from '@angular/core';

export interface UserInfo {
  name: string;
  color: string;
}

const KEY = 'synapse-user'; 

@Injectable({ providedIn: 'root' })
export class User {
  //starts with whatever was saved last time, or a random name
  readonly user = signal<UserInfo>(this.load());

  update(name: string, color: string) {
    const user = { name: name.trim() || this.user().name, color };
    this.user.set(user);
    try { localStorage.setItem(KEY, JSON.stringify(user)); } catch {}
  }

  private load(): UserInfo {
    try {
      const saved = localStorage.getItem(KEY);
      if (saved) return JSON.parse(saved);
    } catch {}
    return { name: 'User' + Math.floor(Math.random() * 100), color: '#30bced' };
  }
}