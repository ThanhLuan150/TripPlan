import {PermissionsAndroid, Platform} from 'react-native';

// Android: the app declares CAMERA, so the picker refuses to open the camera until the person allows it.
export async function allowCamera(): Promise<boolean> {
  if (Platform.OS !== 'android') {return true;}
  const answer = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA);
  return answer === PermissionsAndroid.RESULTS.GRANTED;
}
