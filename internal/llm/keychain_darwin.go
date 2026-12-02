//go:build darwin && cgo

package llm

/*
#cgo LDFLAGS: -framework Security -framework CoreFoundation
#include <Security/Security.h>
#include <stdlib.h>
#include <string.h>

static CFMutableDictionaryRef lal_query(const char *account) {
    CFMutableDictionaryRef q = CFDictionaryCreateMutable(NULL, 0,
        &kCFTypeDictionaryKeyCallBacks, &kCFTypeDictionaryValueCallBacks);
    CFStringRef service = CFSTR("com.yango.lal.llm");
    CFStringRef name = CFStringCreateWithCString(NULL, account, kCFStringEncodingUTF8);
    CFDictionarySetValue(q, kSecClass, kSecClassGenericPassword);
    CFDictionarySetValue(q, kSecAttrService, service);
    CFDictionarySetValue(q, kSecAttrAccount, name);
    CFRelease(name);
    return q;
}
static OSStatus lal_set(const char *account, const char *value) {
    CFMutableDictionaryRef q = lal_query(account);
    CFDataRef data = CFDataCreate(NULL, (const UInt8 *)value, strlen(value));
    CFDictionarySetValue(q, kSecValueData, data);
    OSStatus result = SecItemAdd(q, NULL);
    CFRelease(data);
    CFRelease(q);
    return result;
}
static OSStatus lal_get(const char *account, void **value, long *length) {
    CFMutableDictionaryRef q = lal_query(account);
    CFDictionarySetValue(q, kSecReturnData, kCFBooleanTrue);
    CFTypeRef result = NULL;
    OSStatus status = SecItemCopyMatching(q, &result);
    if (status == errSecSuccess) {
        *length = CFDataGetLength((CFDataRef)result);
        *value = malloc(*length);
        memcpy(*value, CFDataGetBytePtr((CFDataRef)result), *length);
        CFRelease(result);
    }
    CFRelease(q);
    return status;
}
static OSStatus lal_delete(const char *account) {
    CFMutableDictionaryRef q = lal_query(account);
    OSStatus status = SecItemDelete(q);
    CFRelease(q);
    return status;
}
*/
import "C"

import (
	"fmt"
	"unsafe"
)

type Keychain struct{}

func keychainError(status C.OSStatus) error {
	return fmt.Errorf("macOS Keychain 操作失败（%d），请检查钥匙串是否解锁及访问权限", int(status))
}

func (Keychain) Set(ref, value string) error {
	account, secret := C.CString(ref), C.CString(value)
	defer C.free(unsafe.Pointer(account))
	defer C.free(unsafe.Pointer(secret))
	if status := C.lal_set(account, secret); status != C.errSecSuccess {
		return keychainError(status)
	}
	return nil
}

func (Keychain) Get(ref string) (string, error) {
	account := C.CString(ref)
	defer C.free(unsafe.Pointer(account))
	var data unsafe.Pointer
	var length C.long
	if status := C.lal_get(account, &data, &length); status != C.errSecSuccess {
		return "", keychainError(status)
	}
	defer C.free(data)
	return C.GoStringN((*C.char)(data), C.int(length)), nil
}

func (Keychain) Delete(ref string) error {
	account := C.CString(ref)
	defer C.free(unsafe.Pointer(account))
	if status := C.lal_delete(account); status != C.errSecSuccess && status != C.errSecItemNotFound {
		return keychainError(status)
	}
	return nil
}
