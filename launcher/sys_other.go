//go:build !windows

package main

import "syscall"

func msg(text string) { println(text) }

func hidden() *syscall.SysProcAttr { return &syscall.SysProcAttr{} }
